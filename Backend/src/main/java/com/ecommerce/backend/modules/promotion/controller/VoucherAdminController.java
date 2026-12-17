package com.ecommerce.backend.modules.promotion.controller;

import com.ecommerce.backend.modules.promotion.entity.Voucher;
import com.ecommerce.backend.modules.promotion.repository.VoucherRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;
import java.util.Map;

@RestController
@RequestMapping("/admin/vouchers")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class VoucherAdminController {

    private final VoucherRepository voucherRepository;

    public record CreateVoucherRequest(
            @NotBlank(message = "Vui lòng nhập mã giảm giá.")
            @Pattern(
                    regexp = "[A-Za-z0-9_-]{1,40}",
                    message = "Mã chỉ gồm chữ, số, dấu gạch ngang hoặc gạch dưới."
            )
            String code,

            @NotNull(message = "Vui lòng nhập số tiền giảm.")
            @DecimalMin(value = "1", message = "Số tiền giảm phải lớn hơn 0.")
            @Digits(integer = 13, fraction = 2)
            BigDecimal discountAmount,

            @NotNull(message = "Vui lòng nhập giá trị đơn tối thiểu.")
            @DecimalMin(value = "0", message = "Giá trị đơn tối thiểu không được âm.")
            @Digits(integer = 13, fraction = 2)
            BigDecimal minimumOrder,

            @NotNull(message = "Vui lòng chọn thời gian bắt đầu.")
            LocalDateTime startsAt,

            @NotNull(message = "Vui lòng chọn thời gian kết thúc.")
            LocalDateTime endsAt,

            @NotNull(message = "Vui lòng nhập số lượt sử dụng.")
            @Min(value = 1, message = "Số lượt sử dụng tối thiểu là 1.")
            Integer usageLimit
    ) {
    }

    public record UpdateActiveRequest(
            @NotNull(message = "Thiếu trạng thái mã giảm giá.")
            Boolean active
    ) {
    }

    public record VoucherResponse(
            Long id,
            String code,
            BigDecimal discountAmount,
            BigDecimal minimumOrder,
            LocalDateTime startsAt,
            LocalDateTime endsAt,
            Integer usageLimit,
            Integer usedCount,
            boolean active
    ) {
    }

    public record VoucherPageResponse(
            List<VoucherResponse> vouchers,
            long total,
            int page,
            int totalPages
    ) {
    }

    @PostMapping
    @Transactional
    public ResponseEntity<VoucherResponse> create(
            @Valid @RequestBody CreateVoucherRequest request
    ) {
        String code = request.code().trim().toUpperCase(Locale.ROOT);

        if (!request.endsAt().isAfter(request.startsAt())) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Thời gian kết thúc phải sau thời gian bắt đầu."
            );
        }

        if (voucherRepository.existsByCode(code)) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Mã giảm giá đã tồn tại."
            );
        }

        Voucher voucher = Voucher.builder()
                .code(code)
                .discountAmount(request.discountAmount())
                .minimumOrder(request.minimumOrder())
                .startsAt(request.startsAt())
                .endsAt(request.endsAt())
                .usageLimit(request.usageLimit())
                .usedCount(0)
                .active(true)
                .build();

        try {
            Voucher saved = voucherRepository.saveAndFlush(voucher);

            return ResponseEntity
                    .status(HttpStatus.CREATED)
                    .body(toResponse(saved));
        } catch (DataIntegrityViolationException exception) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Không thể tạo mã giảm giá; hãy kiểm tra mã đã tồn tại."
            );
        }
    }

    @GetMapping
    @Transactional(readOnly = true)
    public VoucherPageResponse list(
            @RequestParam(defaultValue = "1") int page
    ) {
        if (page < 1) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Trang không hợp lệ."
            );
        }

        var result = voucherRepository.findAll(
                PageRequest.of(
                        page - 1,
                        20,
                        org.springframework.data.domain.Sort.by(
                                org.springframework.data.domain.Sort.Direction.DESC,
                                "id"
                        )
                )
        );

        return new VoucherPageResponse(
                result.getContent().stream()
                        .map(this::toResponse)
                        .toList(),
                result.getTotalElements(),
                page,
                result.getTotalPages()
        );
    }

    @PatchMapping("/{id}/active")
    @Transactional
    public VoucherResponse updateActive(
            @PathVariable Long id,
            @Valid @RequestBody UpdateActiveRequest request
    ) {
        Voucher voucher = voucherRepository.findById(id)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Không tìm thấy mã giảm giá."
                ));

        voucher.setActive(request.active());

        return toResponse(voucherRepository.saveAndFlush(voucher));
    }

    private VoucherResponse toResponse(Voucher voucher) {
        return new VoucherResponse(
                voucher.getId(),
                voucher.getCode(),
                voucher.getDiscountAmount(),
                voucher.getMinimumOrder(),
                voucher.getStartsAt(),
                voucher.getEndsAt(),
                voucher.getUsageLimit(),
                voucher.getUsedCount(),
                voucher.isActive()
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
                                ? "Không xử lý được mã giảm giá."
                                : exception.getReason()
                ));
    }
}