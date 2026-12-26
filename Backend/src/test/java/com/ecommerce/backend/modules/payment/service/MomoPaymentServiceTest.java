package com.ecommerce.backend.modules.payment.service;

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

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class MomoPaymentServiceTest {

    @Mock private OrderRepository orders;
    @Mock private PaymentRepository payments;
    @Mock private ProductRepository products;
    @Mock private UserRepository users;
    @Mock private VoucherService voucherService;
    @Mock private com.ecommerce.backend.modules.notification.service.NotificationService notifications;
    @Mock private PlatformTransactionManager transactionManager;

    private MomoPaymentService service;

    @BeforeEach
    void setUp() {
        lenient().when(transactionManager.getTransaction(any())).thenReturn(new SimpleTransactionStatus());
        service = new MomoPaymentService(orders, payments, products, users, voucherService, notifications,
                new PaymentTransactions(transactionManager, org.mockito.Mockito.mock(jakarta.persistence.EntityManager.class)));
        ReflectionTestUtils.setField(service, "enabled", true);
        ReflectionTestUtils.setField(service, "partnerCode", "PARTNER_TEST");
        ReflectionTestUtils.setField(service, "accessKey", "ACCESS_TEST");
        ReflectionTestUtils.setField(service, "secretKey", "SECRET_TEST_123456");
        ReflectionTestUtils.setField(service, "redirectUrl", "http://localhost:5173/payments/momo");
        ReflectionTestUtils.setField(service, "ipnUrl", "https://example.ngrok-free.app/api/payments/momo/ipn");
        ReflectionTestUtils.setField(service, "maxAmount", 50_000_000L);
    }

    @Test
    void isReady_requiresEnabledAndHttpsIpn() {
        assertTrue(service.isReady());

        ReflectionTestUtils.setField(service, "ipnUrl", "http://localhost:5000/api/payments/momo/ipn");
        assertFalse(service.isReady());

        ReflectionTestUtils.setField(service, "ipnUrl", "https://example.ngrok-free.app/api/payments/momo/ipn");
        ReflectionTestUtils.setField(service, "enabled", false);
        assertFalse(service.isReady());
    }

    @Test
    void validateCheckout_rejectsOutOfRangeOrFractionalAmounts() {
        assertDoesNotThrow(() -> service.validateCheckout(new BigDecimal("1000000")));
        assertThrows(ResponseStatusException.class, () -> service.validateCheckout(new BigDecimal("500")));
        assertThrows(ResponseStatusException.class, () -> service.validateCheckout(new BigDecimal("50000001")));
        assertThrows(ResponseStatusException.class, () -> service.validateCheckout(new BigDecimal("1000.50")));
    }

    @Test
    void ipn_validSignatureSuccess_marksPaidIdempotently() throws Exception {
        Order order = sampleOrder("ORD-MOMO-1", 1000000L, 5, 2);
        Payment payment = samplePayment(order, "req-1");

        when(orders.findByOrderCodeForUpdate("ORD-MOMO-1")).thenReturn(Optional.of(order));
        when(payments.findByOrderIdForUpdate(1L)).thenReturn(Optional.of(payment));

        Map<String, Object> body = signedIpn("ORD-MOMO-1", "req-1", 1000000L, 0, 99887766L);

        service.ipn(body);
        assertEquals(PaymentStatus.SUCCESS, payment.getStatus());
        assertEquals("MOMO-99887766", payment.getTransactionCode());

        // Gọi IPN trùng lần 2 không lỗi và không ghi đè
        service.ipn(body);
        assertEquals(PaymentStatus.SUCCESS, payment.getStatus());
        verify(notifications, times(1)).orderPaid(order, "MoMo");
    }

    @Test
    void ipn_invalidSignature_throwsBadRequest() throws Exception {
        Map<String, Object> body = signedIpn("ORD-MOMO-1", "req-1", 1000000L, 0, 99887766L);
        body.put("signature", "0".repeat(64));
        assertThrows(ResponseStatusException.class, () -> service.ipn(body));
    }

    @Test
    void ipn_finalFailure_cancelsOrderAndRestocksOnce() throws Exception {
        Order order = sampleOrder("ORD-MOMO-2", 1000000L, 0, 2);
        order.setVoucherCode("GIAM50K");
        Product product = order.getItems().get(0).getProduct();
        product.setStatus(ProductStatus.OUT_OF_STOCK);
        Payment payment = samplePayment(order, "req-2");

        when(orders.findByOrderCodeForUpdate("ORD-MOMO-2")).thenReturn(Optional.of(order));
        when(payments.findByOrderIdForUpdate(1L)).thenReturn(Optional.of(payment));
        when(products.findByIdForCheckout(10L)).thenReturn(Optional.of(product));

        Map<String, Object> body = signedIpn("ORD-MOMO-2", "req-2", 1000000L, 1006, 0L);

        service.ipn(body);
        assertEquals(OrderStatus.CANCELLED, order.getStatus());
        assertEquals(PaymentStatus.FAILED, payment.getStatus());
        assertEquals(2, product.getStock());
        assertEquals(ProductStatus.PUBLISHED, product.getStatus());
        verify(voucherService, times(1)).releaseForCancelledOrder("GIAM50K");

        // IPN thất bại gửi lại lần 2 không hoàn kho hoặc hoàn voucher trùng
        service.ipn(body);
        assertEquals(2, product.getStock());
        verify(voucherService, times(1)).releaseForCancelledOrder("GIAM50K");
    }

    @Test
    void cancel_blocksAfterMomoStarted() {
        User user = User.builder().id(9L).email("u@test.com").build();
        Order order = sampleOrder("ORD-MOMO-3", 1000000L, 5, 1);
        Payment payment = samplePayment(order, "req-3");
        payment.setMomoStartedAt(LocalDateTime.now());

        when(users.findByEmail("u@test.com")).thenReturn(Optional.of(user));
        when(orders.findOwnedOrderForUpdate("ORD-MOMO-3", 9L)).thenReturn(Optional.of(order));
        when(payments.findByOrderIdForUpdate(1L)).thenReturn(Optional.of(payment));

        assertThrows(ResponseStatusException.class, () -> service.cancel("u@test.com", "ORD-MOMO-3"));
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

    private Payment samplePayment(Order order, String requestId) {
        return Payment.builder()
                .id(100L)
                .order(order)
                .paymentMethod(PaymentMethod.MOMO)
                .amount(order.getTotalAmount())
                .status(PaymentStatus.PENDING)
                .momoRequestId(requestId)
                .momoRedirectUrl("http://localhost:5173/payments/momo")
                .momoIpnUrl("https://example.ngrok-free.app/api/payments/momo/ipn")
                .build();
    }

    private Map<String, Object> signedIpn(String orderCode, String requestId, long amount, int resultCode, long transId) throws Exception {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("partnerCode", "PARTNER_TEST");
        body.put("orderId", orderCode);
        body.put("requestId", requestId);
        body.put("amount", amount);
        body.put("orderInfo", "Zentro Store " + orderCode);
        body.put("orderType", "momo_wallet");
        body.put("transId", transId);
        body.put("resultCode", resultCode);
        body.put("message", "Test");
        body.put("payType", "qr");
        body.put("responseTime", 1700000000000L);
        body.put("extraData", "");

        String raw = String.join("&",
                "accessKey=ACCESS_TEST",
                "amount=" + body.get("amount"),
                "extraData=" + body.get("extraData"),
                "message=" + body.get("message"),
                "orderId=" + body.get("orderId"),
                "orderInfo=" + body.get("orderInfo"),
                "orderType=" + body.get("orderType"),
                "partnerCode=" + body.get("partnerCode"),
                "payType=" + body.get("payType"),
                "requestId=" + body.get("requestId"),
                "responseTime=" + body.get("responseTime"),
                "resultCode=" + body.get("resultCode"),
                "transId=" + body.get("transId")
        );
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("SECRET_TEST_123456".getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
        body.put("signature", HexFormat.of().formatHex(mac.doFinal(raw.getBytes(StandardCharsets.UTF_8))));
        return body;
    }
}
