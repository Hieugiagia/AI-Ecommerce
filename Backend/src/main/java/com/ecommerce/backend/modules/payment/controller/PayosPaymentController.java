package com.ecommerce.backend.modules.payment.controller;

import com.ecommerce.backend.modules.payment.service.PayosPaymentService;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.Map;

@RestController
@RequestMapping("/payments/payos")
@RequiredArgsConstructor
public class PayosPaymentController {

    private final PayosPaymentService payos;

    @GetMapping("/{orderCode}")
    public Map<String, Object> status(
            @AuthenticationPrincipal String email,
            @PathVariable String orderCode
    ) {
        return payos.status(email, orderCode);
    }

    @PostMapping("/{orderCode}")
    public Map<String, Object> start(
            @AuthenticationPrincipal String email,
            @PathVariable String orderCode
    ) {
        return payos.start(email, orderCode);
    }

    @PostMapping("/{orderCode}/refresh")
    public Map<String, Object> refresh(
            @AuthenticationPrincipal String email,
            @PathVariable String orderCode
    ) {
        return payos.refresh(email, orderCode);
    }

    @PostMapping("/{orderCode}/cancel")
    public Map<String, Object> cancel(
            @AuthenticationPrincipal String email,
            @PathVariable String orderCode
    ) {
        return payos.cancel(email, orderCode);
    }

    @PostMapping("/webhook")
    public ResponseEntity<Map<String, Object>> webhook(
            @RequestBody(required = false) Map<String, Object> body
    ) {
        payos.webhook(body);
        return ResponseEntity.ok(Map.of("success", true));
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> handleStatus(ResponseStatusException exception) {
        return ResponseEntity
                .status(exception.getStatusCode())
                .body(Map.of(
                        "message",
                        exception.getReason() == null
                                ? "Không xử lý được thanh toán PayOS."
                                : exception.getReason()
                ));
    }
}
