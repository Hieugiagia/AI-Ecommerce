package com.ecommerce.backend;

import com.ecommerce.backend.modules.order.controller.RevenueController;
import com.ecommerce.backend.modules.order.dto.*;
import com.ecommerce.backend.modules.order.service.*;
import com.ecommerce.backend.modules.payment.service.MomoPaymentService;
import com.ecommerce.backend.modules.payment.service.PayosPaymentService;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.EnumSource;
import java.util.Map;
import java.util.TreeMap;
import java.util.HexFormat;
import java.util.stream.Collectors;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import static java.nio.charset.StandardCharsets.UTF_8;
import com.ecommerce.backend.modules.order.entity.*;
import com.ecommerce.backend.modules.payment.entity.*;
import com.ecommerce.backend.modules.product.controller.*;
import com.ecommerce.backend.modules.product.entity.*;
import com.ecommerce.backend.modules.user.controller.AdminUserController;
import com.ecommerce.backend.modules.user.entity.*;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.AfterEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest(properties={
        "PAYMENT_RECONCILIATION_ENABLED=false", "MOMO_ENABLED=true", "MOMO_PARTNER_CODE=QA",
        "MOMO_ACCESS_KEY=access", "MOMO_SECRET_KEY=fixture-only", "MOMO_IPN_URL=https://example.invalid/ipn",
        "PAYOS_ENABLED=true", "PAYOS_CLIENT_ID=fixture", "PAYOS_API_KEY=fixture", "PAYOS_CHECKSUM_KEY=fixture-only"
})
@Transactional
class StoreOperationsTest {
    @Autowired EntityManager em;
    @Autowired InventoryController inventory;
    @Autowired AdminReviewController moderation;
    @Autowired ProductReviewController reviews;
    @Autowired AdminUserController users;
    @Autowired RevenueController reports;
    @Autowired CartService cart;
    @Autowired CheckoutService checkout;
    @Autowired AdminOrderService orders;
    @Autowired MomoPaymentService momo;
    @Autowired PayosPaymentService payos;
    User buyer;
    Product product;

    void login(String role) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                "admin@example.invalid", null, List.of(new SimpleGrantedAuthority(role))));
    }

    @BeforeEach void setup() {
        login("ROLE_ADMIN");
        String key = UUID.randomUUID().toString();
        buyer = User.builder().email(key+"@example.invalid").passwordHash("test").fullName("Test").build();
        em.persist(buyer);
        var c = Category.builder().name(key).slug(key).build();
        em.persist(c);
        product = Product.builder().category(c).slug(key).name(key).price(BigDecimal.TEN)
                .status(ProductStatus.OUT_OF_STOCK).build();
        em.persist(product);
        em.flush();
    }
    @AfterEach void clear() { SecurityContextHolder.clearContext(); }

    @Test void receiptAndRetry() {
        var receipt = new InventoryController.Receipt(7,"Test",UUID.randomUUID());
        long id = product.getId();
        String admin = "admin@example.invalid";
        assertEquals(false,inventory.receive(admin,id,receipt).get("duplicate"));
        assertEquals(true,inventory.receive(admin,id,receipt).get("duplicate"));
        assertEquals(7, product.getStock());
        assertEquals(ProductStatus.PUBLISHED,product.getStatus());
        product.setStock(4);
        em.flush();
        assertEquals(3L,inventory.history(id,1).get("total"));
    }

    private String signature(String prefix, Map<String,Object> fields) throws Exception {
        var raw = new TreeMap<>(fields).entrySet().stream()
                .map(e -> e.getKey()+"="+e.getValue()).collect(Collectors.joining("&"));
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec("fixture-only".getBytes(UTF_8),"HmacSHA256"));
        return HexFormat.of().formatHex(mac.doFinal((prefix+raw).getBytes(UTF_8)));
    }

    @ParameterizedTest
    @EnumSource(value=PaymentMethod.class, names={"COD","MOMO","PAYOS"})
    void checkoutToDelivery(PaymentMethod method) throws Exception {
        product.setPrice(BigDecimal.valueOf(600000));
        product.setStock(3);
        product.setStatus(ProductStatus.PUBLISHED);
        em.flush();
        String email = buyer.getEmail();
        cart.addItem(email,new AddCartItemRequest(product.getId(),1));
        var request = new CheckoutRequest(UUID.randomUUID().toString(),method,product.getPrice(),
                new ShippingInfoRequest("Test","0900000000","HCM","Test","Test",null),null);
        var order = checkout.checkout(email,request);
        assertEquals(order.id(),checkout.checkout(email,request).id());
        var payment = em.createQuery("select p from Payment p where p.order.id=:id",Payment.class)
                .setParameter("id",order.id()).getSingleResult();
        if(method==PaymentMethod.PAYOS) {
            Map<String,Object> data = Map.of("orderCode",payment.getPayosOrderCode(),"amount",600000,
                    "reference","TEST-"+order.id(),"code","00");
            Map<String,Object> event = Map.of("success",true,"code","00","data",data,"signature",signature("",data));
            payos.webhook(event);
            payos.webhook(event);
        }
        if(method==PaymentMethod.MOMO) {
            Map<String,Object> event = new TreeMap<>();
            event.put("amount",600000);
            event.put("orderId",order.orderCode());
            event.put("requestId",payment.getMomoRequestId());
            event.put("partnerCode","QA");
            event.put("orderInfo","Zentro Store "+order.orderCode());
            event.put("orderType","momo_wallet");
            event.put("extraData","");
            event.put("payType","qr");
            event.put("transId",9000000L+order.id());
            event.put("message","success");
            event.put("responseTime",System.currentTimeMillis());
            event.put("resultCode",0);
            event.put("signature",signature("accessKey=access&",event));
            momo.ipn(event);
            momo.ipn(event);
        }
        var state = OrderStatus.PENDING;
        for (var next : List.of(OrderStatus.CONFIRMED,OrderStatus.PROCESSING,OrderStatus.SHIPPED,OrderStatus.DELIVERED)) {
            var result = orders.updateStatus(order.orderCode(),new UpdateOrderStatusRequest(state,next,
                    method==PaymentMethod.COD && next==OrderStatus.DELIVERED));
            assertEquals(next,result.order().status());
            state=next;
        }
        em.flush();
        em.clear();
        assertEquals(PaymentStatus.SUCCESS,orders.getOrder(order.orderCode()).order().paymentStatus());
        assertEquals(2,em.find(Product.class,product.getId()).getStock());
        var summary = (Map<?,?>)reports.summary().get("sales");
        assertTrue(((Number)summary.get("unitsSold")).longValue()>=1);
        assertTrue(((Number)summary.get("completedOrders")).longValue()>=1);
    }

    @Test void moderateAndRestore() {
        var review = ProductReview.builder().user(buyer).product(product).comment("Test").rating(4).build();
        em.persist(review);
        em.flush();
        moderation.moderate(review.getId(),new AdminReviewController.Moderation(true));
        assertNull(reviews.getReviews(product.getId(),1).averageRating());
        assertEquals(0,reviews.getReviews(product.getId(),1).total());
        moderation.moderate(review.getId(),new AdminReviewController.Moderation(false));
        assertEquals(4.0,reviews.getReviews(product.getId(),1).averageRating());
    }

    @Test void blockAndRestore() {
        for (var status : List.of(UserStatus.BLOCKED,UserStatus.ACTIVE)) {
            var result = users.updateStatus("admin@example.invalid", buyer.getId(),
                    new AdminUserController.UpdateUserStatusRequest(status));
            assertEquals(status,result.status());
        }
        assertEquals(1L,buyer.getAuthVersion());
    }

    @Test void forbidBuyer() {
        login("ROLE_USER");
        assertThrows(AccessDeniedException.class, () -> inventory.history(product.getId(),1));
        assertThrows(AccessDeniedException.class, () -> reports.report(RevenueController.Period.DAY,null,null));
        assertThrows(AccessDeniedException.class, () -> moderation.list(1,"",null));
        assertThrows(AccessDeniedException.class, () -> users.list(1,20,"",null));
    }

    @Test void reportIncludesMoreThanFiftyPaidDeliveries() {
        var date = LocalDate.of(2042,1,2);
        for(int i=0;i<53;i++) {
            var order = Order.builder().orderCode(UUID.randomUUID().toString()).user(buyer)
                    .receiverName("Test").receiverPhone("0900000000").shippingAddress("Test")
                    .shippingFee(BigDecimal.TEN).totalAmount(BigDecimal.valueOf(90))
                    .status(i==51 ? OrderStatus.CANCELLED : OrderStatus.DELIVERED).build();
            em.persist(order);
            em.persist(Payment.builder().paymentMethod(PaymentMethod.COD).amount(order.getTotalAmount())
                    .status(i==52 ? PaymentStatus.PENDING : PaymentStatus.SUCCESS).order(order).build());
        }
        em.flush();
        em.createNativeQuery("update orders set created_at='2042-01-02 23:59:59' where user_id=:id")
                .setParameter("id",buyer.getId()).executeUpdate();
        for(var period: RevenueController.Period.values()) {
            var rows = reports.report(period,date,date);
            assertEquals(1,rows.size());
            assertTrue(rows.get(0).get("period").toString().startsWith("2042-01-"));
            assertEquals(51L,rows.get(0).get("orders"));
            assertEquals(4080,((Number)rows.get(0).get("revenue")).intValue());
        }
    }
}
