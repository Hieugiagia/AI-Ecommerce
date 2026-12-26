package com.ecommerce.backend.modules.promotion.controller;

import com.ecommerce.backend.modules.promotion.service.VoucherService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/vouchers")
@RequiredArgsConstructor
public class VoucherController {

    private final VoucherService voucherService;

    public record PreviewVoucherRequest(
            @NotBlank(message = "Vui lòng nhập mã giảm giá.")
            @Pattern(
                    regexp = "\\s*[A-Za-z0-9_-]{1,40}\\s*",
                    message = "Mã giảm giá chỉ gồm chữ, số, dấu gạch ngang hoặc gạch dưới."
            )
            String code,

            @NotNull(message = "Thiếu giá trị tạm tính của đơn hàng.")
            @DecimalMin(value = "0", message = "Giá trị tạm tính không được âm.")
            @Digits(integer = 13, fraction = 2)
            BigDecimal subtotal
    ) {
    }

    @GetMapping("/active")
    public Map<String, List<VoucherService.PublicVoucherResponse>> activeVouchers() {
        return Map.of("vouchers", voucherService.listActiveVouchers());
    }

    @PostMapping("/preview")
    public VoucherService.VoucherPreviewResponse preview(
            @Valid @RequestBody PreviewVoucherRequest request
    ) {
        return voucherService.preview(request.code(), request.subtotal());
    }
}
