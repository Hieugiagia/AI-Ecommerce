package com.ecommerce.backend.modules.payment.service;

import com.ecommerce.backend.modules.notification.service.NotificationService;
import com.ecommerce.backend.modules.order.entity.Order;
import com.ecommerce.backend.modules.order.entity.OrderItem;
import com.ecommerce.backend.modules.order.entity.OrderStatus;
import com.ecommerce.backend.modules.order.repository.OrderRepository;
import com.ecommerce.backend.modules.payment.entity.Payment;
import com.ecommerce.backend.modules.payment.entity.PaymentMethod;
import com.ecommerce.backend.modules.payment.entity.PaymentStatus;
import com.ecommerce.backend.modules.payment.repository.PaymentRepository;
import com.ecommerce.backend.modules.product.entity.Product;
import com.ecommerce.backend.modules.product.entity.ProductStatus;
import com.ecommerce.backend.modules.product.repository.ProductRepository;
import com.ecommerce.backend.modules.promotion.service.VoucherService;
import com.ecommerce.backend.modules.user.entity.User;
import com.ecommerce.backend.modules.user.repository.UserRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PayosPaymentServiceTest {

    @Mock private OrderRepository orders;
    @Mock private PaymentRepository payments;
    @Mock private ProductRepository products;
    @Mock private UserRepository users;
    @Mock private VoucherService voucherService;
    @Mock private NotificationService notificationService;
    @Mock private PlatformTransactionManager transactionManager;

    private PayosPaymentService service;

    @BeforeEach
    void setUp() {
        lenient().when(transactionManager.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        service = new PayosPaymentService(
                orders, payments, products, users, voucherService, notificationService, transactionManager
        );
        ReflectionTestUtils.setField(service, "enabled", true);
        ReflectionTestUtils.setField(service, "clientId", "client-id-test");
        ReflectionTestUtils.setField(service, "apiKey", "api-key-test");
        ReflectionTestUtils.setField(service, "checksumKey", "checksum-secret-test-key");
        ReflectionTestUtils.setField(service, "returnUrl", "http://localhost:5173/payments/payos");
        ReflectionTestUtils.setField(service, "cancelUrl", "http://localhost:5173/payments/payos");
        ReflectionTestUtils.setField(service, "minAmount", 2000L);
        ReflectionTestUtils.setField(service, "maxAmount", 500_000_000L);
    }

    @Test
    void isReady_andValidateCheckout_enforceConfigAndAmountBounds() {
        assertTrue(service.isReady());
        assertDoesNotThrow(() -> service.validateCheckout(new BigDecimal("5000")));
        assertThrows(ResponseStatusException.class, () -> service.validateCheckout(new BigDecimal("1999")));
        assertThrows(ResponseStatusException.class, () -> service.validateCheckout(new BigDecimal("5000.50")));

        ReflectionTestUtils.setField(service, "enabled", false);
        assertFalse(service.isReady());
        assertThrows(ResponseStatusException.class, () -> service.validateCheckout(new BigDecimal("5000")));
    }

    @Test
    void webhook_acceptsVerificationProbeOrderCode123() {
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("orderCode", 123);
        data.put("amount", 3000);
        data.put("description", "VQRIO123");
        data.put("accountNumber", "12345678");
        data.put("reference", "TF230204212323");
        data.put("transactionDateTime", "2023-02-04 18:25:00");
        data.put("currency", "VND");
        data.put("paymentLinkId", "124c33293c43417ab7879e14c8d9eb18");
        data.put("code", "00");
        data.put("desc", "Thành công");
        data.put("counterAccountBankId", null);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("code", "00");
        body.put("desc", "success");
        body.put("success", true);
        body.put("data", data);
        body.put("signature", service.signWebhookData(data));

        assertDoesNotThrow(() -> service.webhook(body));
        verifyNoInteractions(payments, orders);
    }

    @Test
    void webhook_validSignatureMarksPaidIdempotently() {
        long payosOrderCode = 17975000000001L;
        Order order = sampleOrder("ORD-PAYOS-1", 50000L, 4, 1);
        Payment payment = Payment.builder()
                .id(10L)
                .order(order)
                .paymentMethod(PaymentMethod.PAYOS)
                .amount(BigDecimal.valueOf(50000L))
                .status(PaymentStatus.PENDING)
                .payosOrderCode(payosOrderCode)
                .build();

        when(payments.findByPayosOrderCodeForUpdate(payosOrderCode)).thenReturn(Optional.of(payment));
        when(orders.findByOrderCodeForUpdate("ORD-PAYOS-1")).thenReturn(Optional.of(order));

        Map<String, Object> data = new LinkedHashMap<>();
        data.put("orderCode", payosOrderCode);
        data.put("amount", 50000);
        data.put("description", "Zentro #1");
        data.put("reference", "FT261217001");
        data.put("code", "00");
        data.put("counterAccountName", null);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("code", "00");
        body.put("desc", "success");
        body.put("success", true);
        body.put("data", data);
        body.put("signature", service.signWebhookData(data));

        service.webhook(body);
        assertEquals(PaymentStatus.SUCCESS, payment.getStatus());
        assertEquals("PAYOS-FT261217001", payment.getTransactionCode());
        verify(notificationService, times(1)).orderPaid(order, "VietQR (PayOS)");

        // Gửi lại webhook trùng không bắn thông báo lần 2
        service.webhook(body);
        verify(notificationService, times(1)).orderPaid(order, "VietQR (PayOS)");
    }

    @Test
    void webhook_invalidSignatureThrowsBadRequest() {
        Map<String, Object> data = Map.of("orderCode", 17975000000001L, "amount", 50000, "code", "00");
        Map<String, Object> body = Map.of("code", "00", "success", true, "data", data, "signature", "0".repeat(64));

        assertThrows(ResponseStatusException.class, () -> service.webhook(body));
    }

    @Test
    void cancel_beforeStartCancelsOrderRestocksAndReleasesVoucher() {
        User user = User.builder().id(5L).email("u@test.com").build();
        Order order = sampleOrder("ORD-PAYOS-2", 50000L, 0, 2);
        order.setVoucherCode("GIAM50K");
        Product product = order.getItems().get(0).getProduct();
        product.setStatus(ProductStatus.OUT_OF_STOCK);
        Payment payment = Payment.builder()
                .id(11L)
                .order(order)
                .paymentMethod(PaymentMethod.PAYOS)
                .amount(BigDecimal.valueOf(50000L))
                .status(PaymentStatus.PENDING)
                .payosOrderCode(17975000000002L)
                .build();

        when(users.findByEmail("u@test.com")).thenReturn(Optional.of(user));
        when(orders.findOwnedOrderForUpdate("ORD-PAYOS-2", 5L)).thenReturn(Optional.of(order));
        when(payments.findByOrderIdForUpdate(1L)).thenReturn(Optional.of(payment));
        when(products.findByIdForCheckout(10L)).thenReturn(Optional.of(product));

        Map<String, Object> result = service.cancel("u@test.com", "ORD-PAYOS-2");

        assertEquals("CANCELLED", result.get("status"));
        assertEquals(OrderStatus.CANCELLED, order.getStatus());
        assertEquals(2, product.getStock());
        assertEquals(ProductStatus.PUBLISHED, product.getStatus());
        verify(voucherService, times(1)).releaseForCancelledOrder("GIAM50K");
    }

    private Order sampleOrder(String code, long amount, int stock, int qty) {
        Product product = Product.builder().id(10L).name("Phone").stock(stock).status(ProductStatus.PUBLISHED).build();
        Order order = Order.builder()
                .id(1L)
                .orderCode(code)
                .status(OrderStatus.PENDING)
                .totalAmount(BigDecimal.valueOf(amount))
                .items(new ArrayList<>())
                .build();
        order.getItems().add(OrderItem.builder().order(order).product(product).quantity(qty).build());
        return order;
    }
}
