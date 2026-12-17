package com.ecommerce.backend.modules.notification.service;

import com.ecommerce.backend.modules.notification.entity.Notification;
import com.ecommerce.backend.modules.notification.repository.NotificationRepository;
import com.ecommerce.backend.modules.order.entity.Order;
import com.ecommerce.backend.modules.order.entity.OrderStatus;
import com.ecommerce.backend.modules.tradein.entity.TradeInRequest;
import com.ecommerce.backend.modules.tradein.entity.TradeInStatus;
import com.ecommerce.backend.modules.user.entity.User;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class NotificationService {

    private final NotificationRepository notificationRepository;

    /**
     * Phải được gọi trong transaction đang xử lý đơn.
     * Nếu đơn được rollback thì thông báo cũng rollback.
     */
    @Transactional(propagation = Propagation.MANDATORY)
    public void orderCreated(Order order) {
        save(
                order,
                "Đặt hàng thành công",
                "Đơn hàng " + order.getOrderCode()
                        + " đã được tạo và đang chờ xác nhận."
        );
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void orderStatusChanged(Order order) {
        String statusText = statusText(order.getStatus());

        save(
                order,
                "Cập nhật đơn hàng",
                "Đơn hàng " + order.getOrderCode()
                        + ": " + statusText + "."
        );
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void orderPaid(Order order, String methodLabel) {
        save(
                order,
                "Thanh toán thành công",
                "Đơn hàng " + order.getOrderCode()
                        + " đã được thanh toán qua " + methodLabel + "."
        );
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void tradeInStatusChanged(TradeInRequest tradeIn) {
        String statusText = tradeInStatusText(tradeIn.getStatus());
        String noteSuffix = tradeIn.getAdminNote() != null && !tradeIn.getAdminNote().isBlank()
                ? " Ghi chú: " + tradeIn.getAdminNote()
                : "";

        saveForUser(
                tradeIn.getUser(),
                "Cập nhật yêu cầu thu cũ #" + tradeIn.getId(),
                "Yêu cầu thu cũ thiết bị " + tradeIn.getDevice()
                        + " hiện " + statusText + "." + noteSuffix
        );
    }

    private void save(
            Order order,
            String title,
            String message
    ) {
        saveForUser(order.getUser(), title, message);
    }

    private void saveForUser(
            User user,
            String title,
            String message
    ) {
        var notification = Notification.builder()
                .user(user)
                .title(truncate(title, 150))
                .message(truncate(message, 500))
                .build();

        notificationRepository.save(notification);
    }

    private String truncate(String value, int maxLength) {
        if (value == null || value.length() <= maxLength) {
            return value;
        }
        return value.substring(0, maxLength - 1) + "…";
    }

    private String tradeInStatusText(TradeInStatus status) {
        return switch (status) {
            case PENDING -> "đang chờ xử lý";
            case CONTACTED -> "đã được cửa hàng liên hệ";
            case COMPLETED -> "đã hoàn tất";
            case CANCELLED -> "đã bị hủy";
        };
    }

    private String statusText(OrderStatus status) {
        return switch (status) {
            case PENDING -> "đang chờ xác nhận";
            case CONFIRMED -> "đã được xác nhận";
            case PROCESSING -> "đang được chuẩn bị";
            case SHIPPED -> "đang được giao";
            case DELIVERED -> "đã giao thành công";
            case CANCELLED -> "đã được hủy";
        };
    }
}