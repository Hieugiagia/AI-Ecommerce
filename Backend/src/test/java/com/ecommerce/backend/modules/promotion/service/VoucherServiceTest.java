package com.ecommerce.backend.modules.promotion.service;

import com.ecommerce.backend.common.constant.ErrorCode;
import com.ecommerce.backend.common.exception.AppException;
import com.ecommerce.backend.modules.promotion.entity.Voucher;
import com.ecommerce.backend.modules.promotion.repository.VoucherRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class VoucherServiceTest {

    @Mock
    private VoucherRepository voucherRepository;

    private VoucherService voucherService;

    @BeforeEach
    void setUp() {
        voucherService = new VoucherService(voucherRepository);
    }

    @Test
    void preview_normalizesCodeAndCapsDiscountAtSubtotal() {
        Voucher voucher = activeVoucher("GIAM500K", "500000", "200000", 10, 2);
        when(voucherRepository.findByCode("GIAM500K")).thenReturn(Optional.of(voucher));

        var result = voucherService.preview(" giam500k ", new BigDecimal("350000"));

        assertEquals("GIAM500K", result.code());
        assertEquals(new BigDecimal("350000"), result.discountAmount());
        assertEquals(new BigDecimal("500000"), result.voucherDiscountAmount());
        assertEquals(8, result.remainingUses());
    }

    @Test
    void preview_rejectsInvalidVoucherStates() {
        Voucher inactive = activeVoucher("OFF", "50000", "0", 10, 0);
        inactive.setActive(false);
        when(voucherRepository.findByCode("OFF")).thenReturn(Optional.of(inactive));
        assertErrorCode(ErrorCode.VOUCHER_INACTIVE, () -> voucherService.preview("OFF", new BigDecimal("500000")));

        Voucher future = activeVoucher("SOON", "50000", "0", 10, 0);
        future.setStartsAt(LocalDateTime.now().plusHours(2));
        when(voucherRepository.findByCode("SOON")).thenReturn(Optional.of(future));
        assertErrorCode(ErrorCode.VOUCHER_NOT_STARTED, () -> voucherService.preview("SOON", new BigDecimal("500000")));

        Voucher expired = activeVoucher("OLD", "50000", "0", 10, 0);
        expired.setEndsAt(LocalDateTime.now().minusMinutes(1));
        when(voucherRepository.findByCode("OLD")).thenReturn(Optional.of(expired));
        assertErrorCode(ErrorCode.VOUCHER_EXPIRED, () -> voucherService.preview("OLD", new BigDecimal("500000")));

        Voucher exhausted = activeVoucher("FULL", "50000", "0", 5, 5);
        when(voucherRepository.findByCode("FULL")).thenReturn(Optional.of(exhausted));
        assertErrorCode(ErrorCode.VOUCHER_USAGE_EXCEEDED, () -> voucherService.preview("FULL", new BigDecimal("500000")));

        Voucher minNotMet = activeVoucher("MIN1M", "50000", "1000000", 10, 0);
        when(voucherRepository.findByCode("MIN1M")).thenReturn(Optional.of(minNotMet));
        assertErrorCode(ErrorCode.VOUCHER_MIN_ORDER_NOT_MET, () -> voucherService.preview("MIN1M", new BigDecimal("999999")));
    }

    @Test
    void consumeForCheckout_locksAndIncrementsUsedCount() {
        Voucher voucher = activeVoucher("GIAM50K", "50000", "300000", 3, 1);
        when(voucherRepository.findByCodeForUpdate("GIAM50K")).thenReturn(Optional.of(voucher));
        when(voucherRepository.saveAndFlush(any(Voucher.class))).thenAnswer(inv -> inv.getArgument(0));

        var applied = voucherService.consumeForCheckout(" giam50k ", new BigDecimal("500000"));

        assertNotNull(applied);
        assertEquals("GIAM50K", applied.code());
        assertEquals(new BigDecimal("50000"), applied.discountAmount());
        assertEquals(2, voucher.getUsedCount());
        verify(voucherRepository).saveAndFlush(voucher);
    }

    @Test
    void consumeForCheckout_returnsNullWhenBlank() {
        assertNull(voucherService.consumeForCheckout("   ", new BigDecimal("500000")));
        verifyNoInteractions(voucherRepository);
    }

    @Test
    void releaseForCancelledOrder_decrementsUsedCountSafely() {
        Voucher voucher = activeVoucher("GIAM50K", "50000", "300000", 3, 2);
        when(voucherRepository.findByCodeForUpdate("GIAM50K")).thenReturn(Optional.of(voucher));
        when(voucherRepository.saveAndFlush(any(Voucher.class))).thenAnswer(inv -> inv.getArgument(0));

        voucherService.releaseForCancelledOrder("GIAM50K");
        assertEquals(1, voucher.getUsedCount());

        voucher.setUsedCount(0);
        voucherService.releaseForCancelledOrder("GIAM50K");
        assertEquals(0, voucher.getUsedCount());
    }

    private Voucher activeVoucher(String code, String discount, String minOrder, int limit, int used) {
        return Voucher.builder()
                .id(1L)
                .code(code)
                .discountAmount(new BigDecimal(discount))
                .minimumOrder(new BigDecimal(minOrder))
                .startsAt(LocalDateTime.now().minusDays(1))
                .endsAt(LocalDateTime.now().plusDays(1))
                .usageLimit(limit)
                .usedCount(used)
                .active(true)
                .build();
    }

    private void assertErrorCode(ErrorCode expected, Runnable action) {
        AppException ex = assertThrows(AppException.class, action::run);
        assertEquals(expected, ex.getErrorCode());
    }
}
