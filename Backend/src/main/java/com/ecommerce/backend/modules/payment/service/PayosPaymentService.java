package com.ecommerce.backend.modules.payment.service;

import com.ecommerce.backend.modules.notification.service.NotificationService;
import com.ecommerce.backend.modules.order.entity.Order;
import com.ecommerce.backend.modules.order.entity.OrderStatus;
import com.ecommerce.backend.modules.order.repository.OrderRepository;
import com.ecommerce.backend.modules.payment.entity.Payment;
import com.ecommerce.backend.modules.payment.entity.PaymentMethod;
import com.ecommerce.backend.modules.payment.entity.PaymentStatus;
import com.ecommerce.backend.modules.payment.repository.PaymentRepository;
import com.ecommerce.backend.modules.product.entity.ProductStatus;
import com.ecommerce.backend.modules.product.repository.ProductRepository;
import com.ecommerce.backend.modules.promotion.service.VoucherService;
import com.ecommerce.backend.modules.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.json.JsonParserFactory;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.client.RestClient;
import org.springframework.web.server.ResponseStatusException;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.math.BigDecimal;
import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.LocalDateTime;
import java.util.*;
import java.util.function.Supplier;

@Slf4j
@Service
@RequiredArgsConstructor
public class PayosPaymentService {

    private static final String BASE_URL = "https://api-merchant.payos.vn";
    private static final long WEBHOOK_TEST_ORDER_CODE = 123L;

    private final OrderRepository orders;
    private final PaymentRepository payments;
    private final ProductRepository products;
    private final UserRepository users;
    private final VoucherService voucherService;
    private final NotificationService notificationService;
    private final PlatformTransactionManager transactionManager;

    private final RestClient client = createClient();

    @Value("${PAYOS_ENABLED:false}")
    private boolean enabled;

    @Value("${PAYOS_CLIENT_ID:}")
    private String clientId;

    @Value("${PAYOS_API_KEY:}")
    private String apiKey;

    @Value("${PAYOS_CHECKSUM_KEY:}")
    private String checksumKey;

    @Value("${PAYOS_RETURN_URL:http://localhost:5173/payments/payos}")
    private String returnUrl;

    @Value("${PAYOS_CANCEL_URL:http://localhost:5173/payments/payos}")
    private String cancelUrl;

    @Value("${PAYOS_MIN_AMOUNT:2000}")
    private long minAmount;

    @Value("${PAYOS_MAX_AMOUNT:500000000}")
    private long maxAmount;

    private record Locked(Order order, Payment payment) {
    }

    private record Attempt(
            Long orderId,
            String orderCode,
            BigDecimal amount,
            Long payosOrderCode,
            String checkoutUrl,
            String qrCode,
            PaymentStatus status,
            boolean started,
            boolean canCancel
    ) {
    }

    private static RestClient createClient() {
        HttpClient httpClient = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(5))
                .build();

        var factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(Duration.ofSeconds(30));

        return RestClient.builder()
                .requestFactory(factory)
                .defaultHeader("Accept", MediaType.APPLICATION_JSON_VALUE)
                .build();
    }

    public boolean isReady() {
        return enabled
                && !clientId.isBlank()
                && !apiKey.isBlank()
                && !checksumKey.isBlank()
                && validRedirectUrl(returnUrl)
                && validRedirectUrl(cancelUrl)
                && minAmount >= 1000
                && maxAmount >= minAmount;
    }

    public long minAmount() {
        return minAmount;
    }

    public long maxAmount() {
        return maxAmount;
    }

    public long generateOrderCode(Long orderId) {
        long seconds = System.currentTimeMillis() / 1000L;
        long suffix = Math.abs(orderId == null ? 0L : orderId) % 10_000L;
        return seconds * 10_000L + suffix;
    }

    public void validateCheckout(BigDecimal amount) {
        if (!isReady()) {
            throw error(HttpStatus.SERVICE_UNAVAILABLE, "PayOS chưa được cấu hình.");
        }

        try {
            long value = amount.longValueExact();
            if (value < minAmount || value > maxAmount) {
                throw error(
                        HttpStatus.BAD_REQUEST,
                        "Số tiền nằm ngoài giới hạn thanh toán PayOS (" + minAmount + " – " + maxAmount + " đ)."
                );
            }
        } catch (ArithmeticException exception) {
            throw error(HttpStatus.BAD_REQUEST, "PayOS yêu cầu số tiền VND nguyên.");
        }
    }

    public Map<String, Object> status(String email, String orderCode) {
        return transaction(() -> view(snapshot(owned(email, orderCode))));
    }

    public Map<String, Object> start(String email, String orderCode) {
        Attempt attempt = transaction(() -> {
            Locked locked = owned(email, orderCode);
            Payment payment = locked.payment();

            if (payment.getStatus() != PaymentStatus.PENDING) {
                return snapshot(locked);
            }

            if (locked.order().getStatus() != OrderStatus.PENDING) {
                throw error(HttpStatus.CONFLICT, "Đơn hàng không còn chờ thanh toán.");
            }

            validateCheckout(payment.getAmount());

            if (payment.getPayosOrderCode() == null) {
                payment.setPayosOrderCode(generateOrderCode(locked.order().getId()));
            }
            if (payment.getPayosStartedAt() == null) {
                payment.setPayosStartedAt(LocalDateTime.now());
                payments.saveAndFlush(payment);
            }

            return snapshot(locked);
        });

        if (attempt.status() != PaymentStatus.PENDING || attempt.checkoutUrl() != null) {
            return view(attempt);
        }

        long amount = attempt.amount().longValueExact();
        String description = description(attempt.orderId());
        String orderReturnUrl = buildUrl(returnUrl, attempt.orderCode(), false);
        String orderCancelUrl = buildUrl(cancelUrl, attempt.orderCode(), true);

        String signature = signCreateRequest(amount, orderCancelUrl, description, attempt.payosOrderCode(), orderReturnUrl);

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("orderCode", attempt.payosOrderCode());
        body.put("amount", amount);
        body.put("description", description);
        body.put("cancelUrl", orderCancelUrl);
        body.put("returnUrl", orderReturnUrl);
        body.put("signature", signature);

        Map<String, Object> response = post("/v2/payment-requests", body);
        if (!"00".equals(stringOrEmpty(response.get("code")))) {
            log.warn("PayOS create link failed for {}: code={}, desc={}",
                    attempt.orderCode(), response.get("code"), response.get("desc"));
            throw error(
                    HttpStatus.BAD_GATEWAY,
                    "PayOS chưa tạo được mã thanh toán (" + stringOrEmpty(response.get("desc")) + ")."
            );
        }

        Map<String, Object> data = asMap(response.get("data"));
        validateGatewayData(data, attempt);

        String checkoutUrl = requiredString(data, "checkoutUrl");
        if (!validCheckoutUrl(checkoutUrl)) {
            throw error(HttpStatus.BAD_GATEWAY, "PayOS trả về đường dẫn thanh toán không hợp lệ.");
        }

        String paymentLinkId = stringOrEmpty(data.get("paymentLinkId"));
        String qrCode = stringOrEmpty(data.get("qrCode"));

        return transaction(() -> {
            Locked locked = owned(email, orderCode);
            Payment payment = locked.payment();
            if (payment.getStatus() == PaymentStatus.PENDING) {
                payment.setPayosCheckoutUrl(checkoutUrl);
                if (!paymentLinkId.isBlank()) {
                    payment.setPayosPaymentLinkId(paymentLinkId);
                }
                if (!qrCode.isBlank()) {
                    payment.setPayosQrCode(qrCode);
                }
                payments.saveAndFlush(payment);
            }
            return view(snapshot(locked));
        });
    }

    public Map<String, Object> refresh(String email, String orderCode) {
        Attempt attempt = transaction(() -> snapshot(owned(email, orderCode)));

        if (attempt.status() != PaymentStatus.PENDING || !attempt.started() || attempt.payosOrderCode() == null) {
            return view(attempt);
        }

        requireCredentials();
        Map<String, Object> response = get("/v2/payment-requests/" + attempt.payosOrderCode());
        if (!"00".equals(stringOrEmpty(response.get("code")))) {
            throw error(HttpStatus.BAD_GATEWAY, "Chưa truy vấn được trạng thái từ PayOS.");
        }

        Map<String, Object> data = asMap(response.get("data"));
        validateGatewayData(data, attempt);

        return applyGatewayStatus(attempt, data);
    }

    public Map<String, Object> cancel(String email, String orderCode) {
        Attempt attempt = transaction(() -> snapshot(owned(email, orderCode)));

        if (attempt.status() == PaymentStatus.CANCELLED || attempt.status() == PaymentStatus.FAILED) {
            return view(attempt);
        }
        if (attempt.status() != PaymentStatus.PENDING) {
            throw error(HttpStatus.CONFLICT, "Đơn hàng đã hoàn tất thanh toán, không thể hủy.");
        }

        if (!attempt.started() || attempt.payosOrderCode() == null) {
            return transaction(() -> {
                Locked locked = owned(email, orderCode);
                if (locked.payment().getStatus() == PaymentStatus.PENDING && locked.payment().getPayosStartedAt() == null) {
                    cancelAndRestock(locked, PaymentStatus.CANCELLED, "Khách hủy trước khi tạo mã thanh toán PayOS.");
                }
                return view(snapshot(locked));
            });
        }

        requireCredentials();
        Map<String, Object> response = post(
                "/v2/payment-requests/" + attempt.payosOrderCode() + "/cancel",
                Map.of("cancellationReason", "Khach hang huy thanh toan")
        );

        if (!"00".equals(stringOrEmpty(response.get("code")))) {
            // Có thể đơn vừa thanh toán xong ngay trước lúc bấm hủy -> truy vấn lại để đồng bộ.
            return refresh(email, orderCode);
        }

        Map<String, Object> data = asMap(response.get("data"));
        validateGatewayData(data, attempt);
        return applyGatewayStatus(attempt, data);
    }

    public void webhook(Map<String, Object> body) {
        if (checksumKey.isBlank()) {
            throw error(HttpStatus.SERVICE_UNAVAILABLE, "Chưa cấu hình khóa xác minh PayOS.");
        }
        if (body == null || body.isEmpty()) {
            return;
        }

        Object rawData = body.get("data");
        if (!(rawData instanceof Map<?, ?>)) {
            return;
        }

        Map<String, Object> data = asMap(rawData);
        String receivedSignature = requiredString(body, "signature");
        String expectedSignature = signWebhookData(data);

        if (!receivedSignature.matches("(?i)[0-9a-f]{64}")
                || !MessageDigest.isEqual(
                HexFormat.of().parseHex(expectedSignature),
                HexFormat.of().parseHex(receivedSignature)
        )) {
            throw error(HttpStatus.BAD_REQUEST, "Chữ ký webhook PayOS không hợp lệ.");
        }

        long payosOrderCode = longValue(data, "orderCode");
        // PayOS gửi gói tin thử nghiệm orderCode = 123 khi lưu Webhook URL trên my.payos.vn.
        // Mã đơn thật luôn >= 10^13 nên không bao giờ trùng 123.
        if (payosOrderCode == WEBHOOK_TEST_ORDER_CODE) {
            log.info("Accepted PayOS webhook verification probe (orderCode=123).");
            return;
        }

        boolean success = Boolean.TRUE.equals(body.get("success"))
                && "00".equals(stringOrEmpty(body.get("code")))
                && "00".equals(stringOrEmpty(data.get("code")));

        if (!success) {
            return;
        }

        BigDecimal paidAmount = new BigDecimal(requiredString(data, "amount"));
        String reference = stringOrEmpty(data.get("reference"));

        transaction(() -> {
            Payment payment = payments.findByPayosOrderCodeForUpdate(payosOrderCode)
                    .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Không tìm thấy giao dịch PayOS."));
            Order order = orders.findByOrderCodeForUpdate(payment.getOrder().getOrderCode())
                    .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hàng."));

            if (payment.getPaymentMethod() != PaymentMethod.PAYOS
                    || paidAmount.compareTo(order.getTotalAmount()) != 0
                    || payment.getAmount().compareTo(order.getTotalAmount()) != 0) {
                throw error(HttpStatus.CONFLICT, "Số tiền webhook PayOS không khớp đơn hàng.");
            }

            if (payment.getStatus() == PaymentStatus.SUCCESS) {
                return null;
            }
            if (payment.getStatus() != PaymentStatus.PENDING || order.getStatus() != OrderStatus.PENDING) {
                throw error(HttpStatus.CONFLICT, "Đơn đã kết thúc nhưng nhận thanh toán PayOS. Cần đối soát thủ công.");
            }

            markPaid(order, payment, reference.isBlank() ? String.valueOf(payosOrderCode) : reference);
            return null;
        });
    }

    private Map<String, Object> applyGatewayStatus(Attempt attempt, Map<String, Object> data) {
        String gatewayStatus = stringOrEmpty(data.get("status")).toUpperCase(Locale.ROOT);
        long amountPaid = optionalLong(data.get("amountPaid"));
        long expectedAmount = attempt.amount().longValueExact();

        return transaction(() -> {
            Locked locked = byCode(attempt.orderCode());
            Payment payment = locked.payment();

            if (!Objects.equals(attempt.payosOrderCode(), payment.getPayosOrderCode())
                    || attempt.amount().compareTo(locked.order().getTotalAmount()) != 0) {
                throw error(HttpStatus.CONFLICT, "Thông tin thanh toán đã thay đổi.");
            }

            if (payment.getStatus() == PaymentStatus.SUCCESS) {
                return view(snapshot(locked));
            }

            if (payment.getStatus() != PaymentStatus.PENDING) {
                if ("PAID".equals(gatewayStatus)) {
                    throw error(HttpStatus.CONFLICT, "Đơn đã kết thúc nhưng PayOS ghi nhận đã thanh toán. Cần đối soát thủ công.");
                }
                return view(snapshot(locked));
            }

            if ("PAID".equals(gatewayStatus) && amountPaid >= expectedAmount) {
                if (locked.order().getStatus() != OrderStatus.PENDING) {
                    throw error(HttpStatus.CONFLICT, "Trạng thái đơn không phù hợp để ghi nhận thanh toán.");
                }
                String reference = extractReference(data, attempt.payosOrderCode());
                markPaid(locked.order(), payment, reference);
            } else if ("CANCELLED".equals(gatewayStatus) || "EXPIRED".equals(gatewayStatus)) {
                if (amountPaid > 0) {
                    throw error(HttpStatus.CONFLICT, "Giao dịch đã nhận tiền một phần. Cần đối soát thủ công.");
                }
                cancelAndRestock(
                        locked,
                        PaymentStatus.CANCELLED,
                        "PayOS xác nhận giao dịch " + ("EXPIRED".equals(gatewayStatus) ? "hết hạn." : "đã hủy.")
                );
            }

            return view(snapshot(locked));
        });
    }

    private void markPaid(Order order, Payment payment, String reference) {
        payment.setTransactionCode("PAYOS-" + reference);
        payment.setStatus(PaymentStatus.SUCCESS);
        payment.setPaidAt(LocalDateTime.now());
        payments.saveAndFlush(payment);
        notificationService.orderPaid(order, "VietQR (PayOS)");
    }

    private void cancelAndRestock(Locked locked, PaymentStatus paymentStatus, String reason) {
        if (locked.order().getStatus() != OrderStatus.PENDING) {
            throw error(HttpStatus.CONFLICT, "Không thể hủy đơn ở trạng thái hiện tại.");
        }

        var items = locked.order().getItems().stream()
                .sorted(Comparator.comparing(item -> item.getProduct().getId()))
                .toList();

        for (var item : items) {
            var product = products.findByIdForCheckout(item.getProduct().getId())
                    .orElseThrow(() -> error(HttpStatus.CONFLICT, "Không tìm thấy sản phẩm."));
            if (item.getQuantity() == null || item.getQuantity() < 1) {
                throw error(HttpStatus.CONFLICT, "Số lượng hoàn kho không hợp lệ.");
            }
            int restoredStock = Math.addExact(product.getStock(), item.getQuantity());
            product.setStock(restoredStock);
            if (product.getStatus() == ProductStatus.OUT_OF_STOCK && restoredStock > 0) {
                product.setStatus(ProductStatus.PUBLISHED);
            }
        }

        locked.order().setStatus(OrderStatus.CANCELLED);
        locked.order().setCancelReason(reason);
        locked.order().setCancelledAt(LocalDateTime.now());
        locked.payment().setStatus(paymentStatus);

        orders.saveAndFlush(locked.order());
        payments.saveAndFlush(locked.payment());
        voucherService.releaseForCancelledOrder(locked.order().getVoucherCode());
        notificationService.orderStatusChanged(locked.order());
    }

    String signCreateRequest(long amount, String orderCancelUrl, String description, long payosOrderCode, String orderReturnUrl) {
        String raw = "amount=" + amount
                + "&cancelUrl=" + orderCancelUrl
                + "&description=" + description
                + "&orderCode=" + payosOrderCode
                + "&returnUrl=" + orderReturnUrl;
        return hmacSha256(raw);
    }

    String signWebhookData(Map<String, Object> data) {
        TreeMap<String, Object> sorted = new TreeMap<>(data);
        StringJoiner joiner = new StringJoiner("&");
        for (Map.Entry<String, Object> entry : sorted.entrySet()) {
            joiner.add(entry.getKey() + "=" + normalizeWebhookValue(entry.getValue()));
        }
        return hmacSha256(joiner.toString());
    }

    private String normalizeWebhookValue(Object value) {
        if (value == null) {
            return "";
        }
        String text = value.toString();
        if ("null".equals(text) || "undefined".equals(text)) {
            return "";
        }
        return text;
    }

    private String hmacSha256(String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(checksumKey.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(data.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception exception) {
            throw new IllegalStateException("Không khởi tạo được chữ ký PayOS.", exception);
        }
    }

    private void validateGatewayData(Map<String, Object> data, Attempt attempt) {
        long returnedCode = longValue(data, "orderCode");
        long returnedAmount = longValue(data, "amount");
        if (returnedCode != attempt.payosOrderCode() || returnedAmount != attempt.amount().longValueExact()) {
            throw error(HttpStatus.BAD_GATEWAY, "Phản hồi PayOS không khớp mã đơn hoặc số tiền.");
        }
    }

    private String extractReference(Map<String, Object> data, Long fallbackOrderCode) {
        Object rawTx = data.get("transactions");
        if (rawTx instanceof List<?> list && !list.isEmpty() && list.get(0) instanceof Map<?, ?> first) {
            String ref = stringOrEmpty(first.get("reference"));
            if (!ref.isBlank()) {
                return ref;
            }
        }
        return String.valueOf(fallbackOrderCode);
    }

    private Map<String, Object> post(String path, Map<String, Object> body) {
        try {
            String json = client.post()
                    .uri(BASE_URL + path)
                    .contentType(MediaType.APPLICATION_JSON)
                    .header("x-client-id", clientId)
                    .header("x-api-key", apiKey)
                    .body(body)
                    .retrieve()
                    .body(String.class);
            return JsonParserFactory.getJsonParser().parseMap(json);
        } catch (RuntimeException exception) {
            log.warn("PayOS POST {} failed: {}", path, exception.getMessage());
            throw error(HttpStatus.BAD_GATEWAY, "Không kết nối được tới PayOS. Vui lòng kiểm tra lại kết quả.");
        }
    }

    private Map<String, Object> get(String path) {
        try {
            String json = client.get()
                    .uri(BASE_URL + path)
                    .header("x-client-id", clientId)
                    .header("x-api-key", apiKey)
                    .retrieve()
                    .body(String.class);
            return JsonParserFactory.getJsonParser().parseMap(json);
        } catch (RuntimeException exception) {
            log.warn("PayOS GET {} failed: {}", path, exception.getMessage());
            throw error(HttpStatus.BAD_GATEWAY, "Không truy vấn được PayOS. Vui lòng thử lại.");
        }
    }

    private void requireCredentials() {
        if (clientId.isBlank() || apiKey.isBlank() || checksumKey.isBlank()) {
            throw error(HttpStatus.SERVICE_UNAVAILABLE, "Chưa cấu hình đầy đủ thông tin kết nối PayOS.");
        }
    }

    private Locked owned(String email, String orderCode) {
        var user = users.findByEmail(email)
                .orElseThrow(() -> error(HttpStatus.UNAUTHORIZED, "Bạn cần đăng nhập."));
        Order order = orders.findOwnedOrderForUpdate(orderCode, user.getId())
                .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hàng."));
        return withPayment(order);
    }

    private Locked byCode(String orderCode) {
        Order order = orders.findByOrderCodeForUpdate(orderCode)
                .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Không tìm thấy đơn hàng."));
        return withPayment(order);
    }

    private Locked withPayment(Order order) {
        Payment payment = payments.findByOrderIdForUpdate(order.getId())
                .orElseThrow(() -> error(HttpStatus.NOT_FOUND, "Không tìm thấy thanh toán."));
        if (payment.getPaymentMethod() != PaymentMethod.PAYOS
                || payment.getAmount().compareTo(order.getTotalAmount()) != 0) {
            throw error(HttpStatus.CONFLICT, "Đơn không có giao dịch PayOS hợp lệ.");
        }
        return new Locked(order, payment);
    }

    private Attempt snapshot(Locked locked) {
        Payment payment = locked.payment();
        return new Attempt(
                locked.order().getId(),
                locked.order().getOrderCode(),
                payment.getAmount(),
                payment.getPayosOrderCode(),
                payment.getPayosCheckoutUrl(),
                payment.getPayosQrCode(),
                payment.getStatus(),
                payment.getPayosStartedAt() != null,
                payment.getStatus() == PaymentStatus.PENDING
                        && locked.order().getStatus() == OrderStatus.PENDING
        );
    }

    private Map<String, Object> view(Attempt attempt) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("orderCode", attempt.orderCode());
        result.put("paymentMethod", "PAYOS");
        result.put("amount", attempt.amount());
        result.put("status", attempt.status().name());
        result.put("environment", "live");
        result.put("canCancel", attempt.canCancel());
        result.put("checkoutUrl", attempt.checkoutUrl());
        result.put("qrCode", attempt.qrCode());
        result.put("payosOrderCode", attempt.payosOrderCode());
        return result;
    }

    private String description(Long orderId) {
        return "Zentro #" + (orderId == null ? "0" : orderId);
    }

    private String buildUrl(String baseUrl, String orderCode, boolean cancelled) {
        String sep = baseUrl.contains("?") ? "&" : "?";
        String encoded = URLEncoder.encode(orderCode, StandardCharsets.UTF_8);
        return baseUrl + sep + "orderCode=" + encoded + (cancelled ? "&cancelled=1" : "");
    }

    private boolean validRedirectUrl(String value) {
        try {
            URI uri = URI.create(value);
            return ("https".equals(uri.getScheme()) || "http".equals(uri.getScheme()))
                    && uri.getHost() != null
                    && uri.getUserInfo() == null
                    && uri.getFragment() == null;
        } catch (RuntimeException exception) {
            return false;
        }
    }

    private boolean validCheckoutUrl(String value) {
        try {
            URI uri = URI.create(value);
            return "https".equals(uri.getScheme())
                    && "pay.payos.vn".equals(uri.getHost())
                    && uri.getUserInfo() == null
                    && uri.getPort() == -1;
        } catch (RuntimeException exception) {
            return false;
        }
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> asMap(Object value) {
        if (value instanceof Map<?, ?> map) {
            Map<String, Object> result = new LinkedHashMap<>();
            map.forEach((k, v) -> result.put(String.valueOf(k), v));
            return result;
        }
        throw error(HttpStatus.BAD_GATEWAY, "Phản hồi PayOS không hợp lệ.");
    }

    private String requiredString(Map<String, Object> map, String key) {
        Object value = map.get(key);
        if (value == null || value.toString().isBlank()) {
            throw error(HttpStatus.BAD_REQUEST, "Thiếu trường PayOS: " + key);
        }
        return value.toString();
    }

    private long longValue(Map<String, Object> map, String key) {
        try {
            Object value = map.get(key);
            if (value instanceof Number num) {
                return num.longValue();
            }
            return Long.parseLong(requiredString(map, key));
        } catch (NumberFormatException exception) {
            throw error(HttpStatus.BAD_REQUEST, "Trường số PayOS không hợp lệ: " + key);
        }
    }

    private long optionalLong(Object value) {
        if (value == null) return 0L;
        if (value instanceof Number num) return num.longValue();
        try {
            return Long.parseLong(value.toString());
        } catch (NumberFormatException exception) {
            return 0L;
        }
    }

    private String stringOrEmpty(Object value) {
        return value == null ? "" : value.toString();
    }

    private <T> T transaction(Supplier<T> action) {
        return new TransactionTemplate(transactionManager).execute(status -> action.get());
    }

    private ResponseStatusException error(HttpStatus status, String message) {
        return new ResponseStatusException(status, message);
    }
}
