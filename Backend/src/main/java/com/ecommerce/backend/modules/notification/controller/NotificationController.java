package com.ecommerce.backend.modules.notification.controller;

import com.ecommerce.backend.modules.notification.entity.Notification;
import com.ecommerce.backend.modules.notification.repository.NotificationRepository;
import com.ecommerce.backend.modules.user.entity.User;
import com.ecommerce.backend.modules.user.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationRepository notificationRepository;
    private final UserRepository userRepository;

    public record NotificationResponse(
            Long id,
            String title,
            String message,
            boolean isRead,
            LocalDateTime createdAt
    ) {
    }

    @GetMapping
    @Transactional(readOnly = true)
    public List<NotificationResponse> getNotifications(
            @AuthenticationPrincipal String email
    ) {
        User user = currentUser(email);

        return notificationRepository
                .findByUserIdOrderByCreatedAtDescIdDesc(
                        user.getId(),
                        PageRequest.of(0, 50)
                )
                .stream()
                .map(this::toResponse)
                .toList();
    }

    @PatchMapping("/{id}/read")
    @Transactional
    public ResponseEntity<Void> markAsRead(
            @AuthenticationPrincipal String email,
            @PathVariable Long id
    ) {
        User user = currentUser(email);

        Notification notification = notificationRepository
                .findByIdAndUserId(id, user.getId())
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Không tìm thấy thông báo."
                ));

        notification.setRead(true);

        return ResponseEntity.noContent().build();
    }

    @PatchMapping("/read-all")
    @Transactional
    public ResponseEntity<Void> markAllAsRead(
            @AuthenticationPrincipal String email
    ) {
        User user = currentUser(email);

        notificationRepository.markAllRead(user.getId());

        return ResponseEntity.noContent().build();
    }

    private User currentUser(String email) {
        if (email == null || email.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Vui lòng đăng nhập."
            );
        }

        return userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Không tìm thấy tài khoản."
                ));
    }

    private NotificationResponse toResponse(
            Notification notification
    ) {
        return new NotificationResponse(
                notification.getId(),
                notification.getTitle(),
                notification.getMessage(),
                notification.isRead(),
                notification.getCreatedAt()
        );
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> handleStatus(
            ResponseStatusException exception
    ) {
        return ResponseEntity
                .status(exception.getStatusCode())
                .body(Map.of(
                        "message",
                        exception.getReason() == null
                                ? "Không xử lý được thông báo."
                                : exception.getReason()
                ));
    }
}