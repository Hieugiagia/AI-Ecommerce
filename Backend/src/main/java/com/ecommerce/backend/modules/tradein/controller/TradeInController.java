package com.ecommerce.backend.modules.tradein.controller;

import com.ecommerce.backend.modules.notification.service.NotificationService;
import com.ecommerce.backend.modules.tradein.entity.TradeInRequest;
import com.ecommerce.backend.modules.tradein.entity.TradeInStatus;
import com.ecommerce.backend.modules.tradein.repository.TradeInRequestRepository;
import com.ecommerce.backend.modules.user.entity.User;
import com.ecommerce.backend.modules.user.repository.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequiredArgsConstructor
public class TradeInController {

    private final TradeInRequestRepository tradeInRepository;
    private final UserRepository userRepository;
    private final NotificationService notificationService;

    public record CreateRequest(
            @NotBlank(message = "Vui lòng nhập thiết bị.")
            @Size(max = 150, message = "Tên thiết bị tối đa 150 ký tự.")
            String device,

            @NotBlank(message = "Vui lòng mô tả tình trạng thiết bị.")
            @Size(max = 1000, message = "Tình trạng tối đa 1000 ký tự.")
            String condition,

            @NotBlank(message = "Vui lòng nhập họ tên.")
            @Size(max = 100, message = "Họ tên tối đa 100 ký tự.")
            String name,

            @NotBlank(message = "Vui lòng nhập số điện thoại.")
            @Pattern(
                    regexp = "\\+?[0-9]{8,15}",
                    message = "Số điện thoại không hợp lệ."
            )
            String phone
    ) {
    }

    public record UpdateRequest(
            @NotNull(message = "Vui lòng chọn trạng thái.")
            TradeInStatus status,

            @Size(max = 1000, message = "Ghi chú tối đa 1000 ký tự.")
            String adminNote
    ) {
    }

    public record TradeInResponse(
            Long id,
            String device,
            String condition,
            String name,
            String phone,
            TradeInStatus status,
            String adminNote,
            LocalDateTime createdAt,
            LocalDateTime updatedAt
    ) {
    }

    public record TradeInPageResponse(
            List<TradeInResponse> requests,
            long total,
            int page,
            int totalPages
    ) {
    }

    @PostMapping("/trade-in-requests")
    @Transactional
    public ResponseEntity<TradeInResponse> create(
            @AuthenticationPrincipal String email,
            @Valid @RequestBody CreateRequest request
    ) {
        User user = currentUser(email);

        TradeInRequest tradeIn = TradeInRequest.builder()
                .user(user)
                .device(request.device().trim())
                .condition(request.condition().trim())
                .name(request.name().trim())
                .phone(request.phone().trim())
                .status(TradeInStatus.PENDING)
                .build();

        TradeInRequest saved = tradeInRepository.saveAndFlush(tradeIn);

        return ResponseEntity
                .status(HttpStatus.CREATED)
                .body(toResponse(saved));
    }

    @GetMapping("/trade-in-requests/my")
    @Transactional(readOnly = true)
    public TradeInPageResponse myRequests(
            @AuthenticationPrincipal String email,
            @RequestParam(defaultValue = "1") int page
    ) {
        User user = currentUser(email);
        PageRequest pageable = pageable(page);

        var result = tradeInRepository
                .findByUserIdOrderByIdDesc(user.getId(), pageable);

        return new TradeInPageResponse(
                result.getContent().stream()
                        .map(this::toResponse)
                        .toList(),
                result.getTotalElements(),
                page,
                result.getTotalPages()
        );
    }

    @GetMapping("/admin/trade-in-requests")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional(readOnly = true)
    public TradeInPageResponse getAll(
            @RequestParam(defaultValue = "1") int page
    ) {
        var result = tradeInRepository
                .findAllByOrderByIdDesc(pageable(page));

        return new TradeInPageResponse(
                result.getContent().stream()
                        .map(this::toResponse)
                        .toList(),
                result.getTotalElements(),
                page,
                result.getTotalPages()
        );
    }

    @PatchMapping("/admin/trade-in-requests/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    @Transactional
    public TradeInResponse update(
            @PathVariable Long id,
            @Valid @RequestBody UpdateRequest request
    ) {
        TradeInRequest tradeIn = tradeInRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Không tìm thấy yêu cầu thu cũ."
                ));

        tradeIn.setStatus(request.status());
        tradeIn.setAdminNote(
                request.adminNote() == null
                        ? null
                        : request.adminNote().trim()
        );

        TradeInRequest saved = tradeInRepository.saveAndFlush(tradeIn);
        notificationService.tradeInStatusChanged(saved);

        return toResponse(saved);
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

    private PageRequest pageable(int page) {
        if (page < 1) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Trang không hợp lệ."
            );
        }

        return PageRequest.of(page - 1, 20);
    }

    private TradeInResponse toResponse(TradeInRequest tradeIn) {
        return new TradeInResponse(
                tradeIn.getId(),
                tradeIn.getDevice(),
                tradeIn.getCondition(),
                tradeIn.getName(),
                tradeIn.getPhone(),
                tradeIn.getStatus(),
                tradeIn.getAdminNote(),
                tradeIn.getCreatedAt(),
                tradeIn.getUpdatedAt()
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
                                ? "Không xử lý được yêu cầu."
                                : exception.getReason()
                ));
    }
}