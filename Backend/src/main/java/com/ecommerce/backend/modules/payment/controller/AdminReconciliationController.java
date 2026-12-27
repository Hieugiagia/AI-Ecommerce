package com.ecommerce.backend.modules.payment.controller;

import com.ecommerce.backend.modules.payment.service.PaymentReconciliationService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/admin/payments/reconciliation")
@RequiredArgsConstructor
public class AdminReconciliationController {
    private final PaymentReconciliationService service;

    @GetMapping
    public PaymentReconciliationService.Queue list(@RequestParam(defaultValue = "1") int page) {
        return service.list(Math.max(1, page));
    }

    @PostMapping("/{orderCode}/check")
    public PaymentReconciliationService.Result check(@PathVariable String orderCode) {
        return service.check(orderCode, true);
    }
}
