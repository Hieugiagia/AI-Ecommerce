package com.ecommerce.backend.modules.user.controller;

import com.ecommerce.backend.modules.order.repository.OrderRepository;
import com.ecommerce.backend.modules.user.entity.Role;
import com.ecommerce.backend.modules.user.entity.User;
import com.ecommerce.backend.modules.user.entity.UserStatus;
import com.ecommerce.backend.modules.user.repository.UserRepository;
import jakarta.persistence.criteria.Predicate;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/admin/users")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminUserController {

    private final UserRepository userRepository;
    private final OrderRepository orderRepository;

    public record UpdateUserStatusRequest(
            @NotNull(message = "Vui lòng chọn trạng thái tài khoản.")
            UserStatus status
    ) {
    }

    public record AdminUserResponse(
            Long id,
            String fullName,
            String email,
            String phone,
            Role role,
            UserStatus status,
            long orderCount,
            LocalDateTime createdAt
    ) {
    }

    public record AdminUserPageResponse(
            List<AdminUserResponse> users,
            long total,
            int page,
            int limit,
            int totalPages
    ) {
    }

    @GetMapping
    @Transactional(readOnly = true)
    public AdminUserPageResponse list(
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "20") int limit,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) String status
    ) {
        if (page < 1 || limit < 1 || limit > 50) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Tham số phân trang không hợp lệ.");
        }

        UserStatus statusFilter = parseStatus(status);

        Specification<User> spec = (root, query, cb) -> {
            List<Predicate> conditions = new ArrayList<>();
            if (statusFilter != null) {
                conditions.add(cb.equal(root.get("status"), statusFilter));
            }
            if (q != null && !q.isBlank()) {
                String keyword = q.trim()
                        .toLowerCase(Locale.ROOT)
                        .replace("\\", "\\\\")
                        .replace("%", "\\%")
                        .replace("_", "\\_");
                String pattern = "%" + keyword + "%";
                conditions.add(cb.or(
                        cb.like(cb.lower(root.<String>get("fullName")), pattern, '\\'),
                        cb.like(cb.lower(root.<String>get("email")), pattern, '\\'),
                        cb.like(cb.coalesce(root.<String>get("phoneNumber"), ""), pattern, '\\')
                ));
            }
            return cb.and(conditions.toArray(new Predicate[0]));
        };

        var result = userRepository.findAll(
                spec,
                PageRequest.of(page - 1, limit, Sort.by(Sort.Direction.DESC, "id"))
        );

        List<User> pageUsers = result.getContent();
        Map<Long, Long> orderCounts = new HashMap<>();
        if (!pageUsers.isEmpty()) {
            List<Long> ids = pageUsers.stream().map(User::getId).toList();
            for (Object[] row : orderRepository.countOrdersByUserIds(ids)) {
                orderCounts.put((Long) row[0], (Long) row[1]);
            }
        }

        List<AdminUserResponse> rows = pageUsers.stream()
                .map(user -> toResponse(user, orderCounts.getOrDefault(user.getId(), 0L)))
                .toList();

        return new AdminUserPageResponse(
                rows,
                result.getTotalElements(),
                page,
                limit,
                result.getTotalPages()
        );
    }

    @PatchMapping("/{id}/status")
    @Transactional
    public AdminUserResponse updateStatus(
            @AuthenticationPrincipal String adminEmail,
            @PathVariable Long id,
            @Valid @RequestBody UpdateUserStatusRequest request
    ) {
        if (request.status() != UserStatus.ACTIVE && request.status() != UserStatus.BLOCKED) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Chỉ hỗ trợ chuyển trạng thái ACTIVE hoặc BLOCKED."
            );
        }

        User user = userRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Không tìm thấy tài khoản."
                ));

        if (user.getEmail().equalsIgnoreCase(adminEmail) || user.getRole() == Role.ROLE_ADMIN) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Không thể thay đổi trạng thái của tài khoản quản trị viên."
            );
        }

        user.setStatus(request.status());
        if (request.status() == UserStatus.BLOCKED) {
            user.setAuthVersion((user.getAuthVersion() == null ? 0L : user.getAuthVersion()) + 1);
        }

        User saved = userRepository.saveAndFlush(user);
        long orders = orderRepository.countOrdersByUserIds(List.of(saved.getId())).stream()
                .mapToLong(row -> (Long) row[1])
                .findFirst()
                .orElse(0L);

        return toResponse(saved, orders);
    }

    private UserStatus parseStatus(String status) {
        if (status == null || status.isBlank() || "all".equalsIgnoreCase(status.trim())) {
            return null;
        }
        try {
            return UserStatus.valueOf(status.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException exception) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Trạng thái lọc không hợp lệ.");
        }
    }

    private AdminUserResponse toResponse(User user, long orderCount) {
        return new AdminUserResponse(
                user.getId(),
                user.getFullName(),
                user.getEmail(),
                user.getPhoneNumber(),
                user.getRole(),
                user.getStatus(),
                orderCount,
                user.getCreatedAt()
        );
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> handleStatus(ResponseStatusException exception) {
        return ResponseEntity
                .status(exception.getStatusCode())
                .body(Map.of(
                        "message",
                        exception.getReason() == null
                                ? "Không xử lý được yêu cầu tài khoản."
                                : exception.getReason()
                ));
    }
}
