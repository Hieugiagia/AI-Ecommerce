package com.ecommerce.backend.modules.payment.service;

import com.ecommerce.backend.modules.order.entity.OrderStatus;
import com.ecommerce.backend.modules.order.repository.OrderRepository;
import com.ecommerce.backend.modules.payment.entity.Payment;
import com.ecommerce.backend.modules.payment.entity.PaymentMethod;
import com.ecommerce.backend.modules.payment.entity.PaymentStatus;
import com.ecommerce.backend.modules.payment.repository.PaymentRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.scheduling.annotation.EnableScheduling;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Service
@EnableScheduling
@RequiredArgsConstructor
@Slf4j
public class PaymentReconciliationService {
    private final PaymentRepository payments;
    private final OrderRepository orders;
    private final MomoPaymentService momo;
    private final PayosPaymentService payos;
    private final PaymentTransactions transactions;

    @Value("${PAYMENT_RECONCILIATION_ENABLED:true}")
    private boolean automatic;

    public record Row(String orderCode, PaymentMethod method, BigDecimal amount, LocalDateTime createdAt,
                      LocalDateTime checkedAt, String reason, boolean canCheck) {}
    public record Queue(List<Row> items, long total, boolean automatic) {}
    public record Result(String orderCode, String outcome) {}

    @Transactional(readOnly = true)
    public Queue list(int page) {
        var entries = payments.pendingOnline(PageRequest.of(page - 1, 15));
        var now = LocalDateTime.now();
        return new Queue(entries.stream().map(p -> row(p, now)).toList(), entries.getTotalElements(), automatic);
    }

    private LocalDateTime started(Payment payment) {
        return payment.getPaymentMethod() == PaymentMethod.MOMO
                ? payment.getMomoStartedAt() : payment.getPayosStartedAt();
    }

    private boolean ready(PaymentMethod method) {
        return (method == PaymentMethod.MOMO && momo.isReady())
                || (method == PaymentMethod.PAYOS && payos.isReady());
    }

    private Row row(Payment p, LocalDateTime now) {
        boolean configured = ready(p.getPaymentMethod());
        String reason = p.getReconciliationIssue();
        if (started(p) == null) reason = "NOT_STARTED";
        else if (!configured) reason = "DISABLED";
        else if (reason == null) reason = started(p).isBefore(now.minusHours(24)) ? "OVERDUE" : "PENDING";
        return new Row(p.getOrder().getOrderCode(), p.getPaymentMethod(), p.getAmount(), p.getCreatedAt(),
                p.getReconciliationCheckedAt(), reason, configured && started(p) != null);
    }

    @Scheduled(initialDelay = 60000, fixedDelay = 300000)
    public void scan() {
        if (!automatic) return;
        List<PaymentMethod> methods = new ArrayList<>();
        if (momo.isReady()) methods.add(PaymentMethod.MOMO);
        if (payos.isReady()) methods.add(PaymentMethod.PAYOS);
        if (methods.isEmpty()) return;

        var due = payments.dueForReconciliation(methods, LocalDateTime.now().minusMinutes(5), PageRequest.of(0, 20));
        for (String code : due) {
            try {
                check(code, false);
            } catch (RuntimeException ex) {
                log.warn("Reconciliation skipped for {} ({})", code, ex.getClass().getSimpleName());
            }
        }
    }

    public Result check(String code, boolean manual) {
        // Claim briefly under the same lock order used by the payment callbacks.
        // The gateway request must run outside the database transaction.
        PaymentMethod method = transactions.run(() -> {
            var order = orders.findByOrderCodeForUpdate(code)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));
            if (order.getStatus() != OrderStatus.PENDING) return null;
            var p = payments.findByOrderIdForUpdate(order.getId()).orElseThrow();
            if (p.getStatus() != PaymentStatus.PENDING || !ready(p.getPaymentMethod()) || started(p) == null) {
                return null;
            }
            var now = LocalDateTime.now();
            var cutoff = now.minusSeconds(manual ? 45 : 300);
            if (p.getReconciliationCheckedAt() != null && p.getReconciliationCheckedAt().isAfter(cutoff)) {
                return null;
            }
            p.setReconciliationCheckedAt(now);
            return p.getPaymentMethod();
        });
        if (method == null) return new Result(code, "SKIPPED");

        String outcome;
        try {
            PaymentStatus result = method == PaymentMethod.MOMO ? momo.reconcile(code) : payos.reconcile(code);
            outcome = result.name();
        } catch (RuntimeException ex) {
            log.warn("Cannot verify {} payment {} ({})", method, code, ex.getClass().getSimpleName());
            outcome = "REVIEW";
        }
        if ("PENDING".equals(outcome) || "REVIEW".equals(outcome)) {
            boolean review = "REVIEW".equals(outcome);
            transactions.run(() -> {
                var order = orders.findByOrderCodeForUpdate(code).orElseThrow();
                var p = payments.findByOrderIdForUpdate(order.getId()).orElseThrow();
                if (p.getStatus() == PaymentStatus.PENDING) {
                    p.setReconciliationIssue(review ? "REVIEW" : null);
                }
                return null;
            });
        }
        return new Result(code, outcome);
    }
}
