package com.ecommerce.backend.modules.promotion.service;

import com.ecommerce.backend.common.constant.ErrorCode;
import com.ecommerce.backend.common.exception.AppException;
import com.ecommerce.backend.modules.promotion.entity.Voucher;
import com.ecommerce.backend.modules.promotion.repository.VoucherRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Locale;

@Service
@RequiredArgsConstructor
public class VoucherService {

    private final VoucherRepository voucherRepository;

    public record AppliedVoucher(
            String code,
            BigDecimal discountAmount
    ) {
    }

    public record VoucherPreviewResponse(
            String code,
            BigDecimal discountAmount,
            BigDecimal voucherDiscountAmount,
            BigDecimal minimumOrder,
            LocalDateTime startsAt,
            LocalDateTime endsAt,
            Integer usageLimit,
            Integer usedCount,
            Integer remainingUses
    ) {
    }

    public record PublicVoucherResponse(
            Long id,
            String code,
            BigDecimal discountAmount,
            BigDecimal minimumOrder,
            LocalDateTime startsAt,
            LocalDateTime endsAt,
            Integer usageLimit,
            Integer usedCount,
            Integer remainingUses
    ) {
    }

    public String normalizeCode(String rawCode) {
        if (rawCode == null) {
            return null;
        }
        String trimmed = rawCode.trim();
        return trimmed.isEmpty() ? null : trimmed.toUpperCase(Locale.ROOT);
    }

    @Transactional(readOnly = true)
    public List<PublicVoucherResponse> listActiveVouchers() {
        LocalDateTime now = LocalDateTime.now();
        return voucherRepository.findActiveAvailable(now)
                .stream()
                .map(v -> new PublicVoucherResponse(
                        v.getId(),
                        v.getCode(),
                        v.getDiscountAmount(),
                        v.getMinimumOrder(),
                        v.getStartsAt(),
                        v.getEndsAt(),
                        v.getUsageLimit(),
                        v.getUsedCount(),
                        Math.max(0, v.getUsageLimit() - v.getUsedCount())
                ))
                .toList();
    }

    @Transactional(readOnly = true)
    public VoucherPreviewResponse preview(String rawCode, BigDecimal subtotal) {
        String code = normalizeCode(rawCode);
        if (code == null) {
            throw new AppException(ErrorCode.VOUCHER_NOT_FOUND);
        }

        Voucher voucher = voucherRepository.findByCode(code)
                .orElseThrow(() -> new AppException(ErrorCode.VOUCHER_NOT_FOUND));

        BigDecimal safeSubtotal = subtotal == null ? BigDecimal.ZERO : subtotal;
        validateEligibility(voucher, safeSubtotal, LocalDateTime.now());

        BigDecimal effectiveDiscount = calculateDiscount(voucher, safeSubtotal);
        return new VoucherPreviewResponse(
                voucher.getCode(),
                effectiveDiscount,
                voucher.getDiscountAmount(),
                voucher.getMinimumOrder(),
                voucher.getStartsAt(),
                voucher.getEndsAt(),
                voucher.getUsageLimit(),
                voucher.getUsedCount(),
                Math.max(0, voucher.getUsageLimit() - voucher.getUsedCount())
        );
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public AppliedVoucher consumeForCheckout(String rawCode, BigDecimal subtotal) {
        String code = normalizeCode(rawCode);
        if (code == null) {
            return null;
        }

        Voucher voucher = voucherRepository.findByCodeForUpdate(code)
                .orElseThrow(() -> new AppException(ErrorCode.VOUCHER_NOT_FOUND));

        validateEligibility(voucher, subtotal, LocalDateTime.now());

        voucher.setUsedCount(voucher.getUsedCount() + 1);
        voucherRepository.saveAndFlush(voucher);

        return new AppliedVoucher(voucher.getCode(), calculateDiscount(voucher, subtotal));
    }

    @Transactional(propagation = Propagation.MANDATORY)
    public void releaseForCancelledOrder(String rawCode) {
        String code = normalizeCode(rawCode);
        if (code == null) {
            return;
        }

        voucherRepository.findByCodeForUpdate(code).ifPresent(voucher -> {
            if (voucher.getUsedCount() != null && voucher.getUsedCount() > 0) {
                voucher.setUsedCount(voucher.getUsedCount() - 1);
                voucherRepository.saveAndFlush(voucher);
            }
        });
    }

    private void validateEligibility(Voucher voucher, BigDecimal subtotal, LocalDateTime now) {
        if (!voucher.isActive()) {
            throw new AppException(ErrorCode.VOUCHER_INACTIVE);
        }
        if (voucher.getStartsAt() != null && now.isBefore(voucher.getStartsAt())) {
            throw new AppException(ErrorCode.VOUCHER_NOT_STARTED);
        }
        if (voucher.getEndsAt() != null && now.isAfter(voucher.getEndsAt())) {
            throw new AppException(ErrorCode.VOUCHER_EXPIRED);
        }
        if (voucher.getUsedCount() >= voucher.getUsageLimit()) {
            throw new AppException(ErrorCode.VOUCHER_USAGE_EXCEEDED);
        }
        if (subtotal.compareTo(voucher.getMinimumOrder()) < 0) {
            throw new AppException(ErrorCode.VOUCHER_MIN_ORDER_NOT_MET);
        }
    }

    private BigDecimal calculateDiscount(Voucher voucher, BigDecimal subtotal) {
        BigDecimal discount = voucher.getDiscountAmount().min(subtotal);
        return discount.compareTo(BigDecimal.ZERO) < 0 ? BigDecimal.ZERO : discount;
    }
}
