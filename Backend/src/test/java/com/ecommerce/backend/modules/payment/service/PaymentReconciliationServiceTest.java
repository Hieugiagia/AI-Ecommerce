package com.ecommerce.backend.modules.payment.service;

import com.ecommerce.backend.modules.order.entity.Order;
import com.ecommerce.backend.modules.order.repository.OrderRepository;
import com.ecommerce.backend.modules.payment.entity.Payment;
import com.ecommerce.backend.modules.payment.entity.PaymentMethod;
import com.ecommerce.backend.modules.payment.entity.PaymentStatus;
import com.ecommerce.backend.modules.payment.repository.PaymentRepository;
import com.ecommerce.backend.modules.user.entity.User;
import jakarta.persistence.EntityManager;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.SimpleTransactionStatus;
import org.springframework.test.util.ReflectionTestUtils;
import java.util.Optional;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

@SpringBootTest(properties = "PAYMENT_RECONCILIATION_ENABLED=false")
@Transactional
class PaymentReconciliationServiceTest {
    @Autowired PaymentReconciliationService service;
    @Autowired PaymentRepository payments;
    @Autowired OrderRepository orders;
    @Autowired EntityManager em;
    @MockitoBean PayosPaymentService payos;
    @MockitoBean MomoPaymentService momo;

    private Payment create(PaymentMethod method) {
        String id = UUID.randomUUID().toString();
        User user = User.builder().email(id + "@example.invalid").fullName("Test").passwordHash("test").build();
        em.persist(user);
        Order order = orders.save(Order.builder().orderCode(id).user(user).totalAmount(BigDecimal.valueOf(50000))
                .receiverName("Test").receiverPhone("0900000000").shippingAddress("Test").build());
        return payments.saveAndFlush(Payment.builder().order(order).paymentMethod(method)
                .amount(order.getTotalAmount()).build());
    }

    @Test
    void scheduledBatchContinuesAfterAnUnavailableGateway() {
        var queue = mock(PaymentRepository.class);
        var orderRepo = mock(OrderRepository.class);
        var manager = mock(PlatformTransactionManager.class);
        when(manager.getTransaction(any())).thenAnswer(i -> new SimpleTransactionStatus());
        var job = new PaymentReconciliationService(queue, orderRepo, momo, payos,
                new PaymentTransactions(manager, mock(EntityManager.class)));
        job.scan();
        verifyNoInteractions(queue);
        ReflectionTestUtils.setField(job, "automatic", true);
        when(momo.isReady()).thenReturn(true);
        when(payos.isReady()).thenReturn(true);
        var now = LocalDateTime.now().minusHours(2);
        var first = Payment.builder().paymentMethod(PaymentMethod.MOMO).momoStartedAt(now).build();
        var second = Payment.builder().paymentMethod(PaymentMethod.PAYOS).payosStartedAt(now).build();
        when(queue.dueForReconciliation(anyList(), any(), any())).thenReturn(List.of("A", "B"));
        when(orderRepo.findByOrderCodeForUpdate("A")).thenReturn(Optional.of(Order.builder().id(1L).build()));
        when(orderRepo.findByOrderCodeForUpdate("B")).thenReturn(Optional.of(Order.builder().id(2L).build()));
        when(queue.findByOrderIdForUpdate(1L)).thenReturn(Optional.of(first));
        when(queue.findByOrderIdForUpdate(2L)).thenReturn(Optional.of(second));
        when(momo.reconcile("A")).thenThrow(new IllegalStateException());
        when(payos.reconcile("B")).thenReturn(PaymentStatus.SUCCESS);
        job.scan();
        assertEquals("REVIEW", first.getReconciliationIssue());
        verify(payos).reconcile("B");
    }

    @Test
    void pendingQueryAndCooldownProtectAgainstRepeatedChecks() {
        var p = create(PaymentMethod.PAYOS);
        var code = p.getOrder().getOrderCode();
        p.setPayosStartedAt(LocalDateTime.now().minusDays(2));
        p.setPayosOrderCode(9000000000000L + p.getId());
        when(payos.isReady()).thenReturn(true);
        when(payos.reconcile(code)).thenReturn(PaymentStatus.PENDING);

        assertEquals(code, payments.findOrderCodeByPayosCode(p.getPayosOrderCode()).orElseThrow());
        var page = payments.pendingOnline(PageRequest.of(0, 1));
        assertTrue(page.getTotalElements() > 0);
        assertFalse(service.list(1).automatic());
        assertTrue(due().contains(code));
        assertEquals("PENDING", service.check(code, true).outcome());
        assertFalse(due().contains(code));
        assertEquals("SKIPPED", service.check(code, true).outcome());
        verify(payos).reconcile(code);
    }

    private List<String> due() {
        return payments.dueForReconciliation(List.of(PaymentMethod.PAYOS),
                LocalDateTime.now().minusMinutes(5), PageRequest.of(0, 10000));
    }

    @Test
    void timeoutFlagsReviewWithoutCancellingOrReleasingStock() {
        var p = create(PaymentMethod.MOMO);
        var code = p.getOrder().getOrderCode();
        p.setMomoStartedAt(LocalDateTime.now().minusDays(5));
        when(momo.isReady()).thenReturn(true);
        when(momo.reconcile(code)).thenThrow(new IllegalStateException("timeout"));
        assertEquals("REVIEW", service.check(code, true).outcome());
        assertEquals("REVIEW", p.getReconciliationIssue());
        assertEquals(PaymentStatus.PENDING, p.getStatus());
        assertNull(p.getOrder().getCancelledAt());
    }

    @Test
    void ignoreCodUnstartedAndAlreadySettledPayments() {
        when(payos.isReady()).thenReturn(true);
        var cod = create(PaymentMethod.COD);
        var p = create(PaymentMethod.PAYOS);
        var code = p.getOrder().getOrderCode();
        assertEquals("SKIPPED", service.check(cod.getOrder().getOrderCode(), true).outcome());
        assertEquals("SKIPPED", service.check(code, true).outcome());
        p.setPayosStartedAt(LocalDateTime.now().minusDays(1));
        p.setStatus(PaymentStatus.SUCCESS);
        assertEquals("SKIPPED", service.check(code, true).outcome());
        verify(payos, never()).reconcile(any());
        verify(momo, never()).reconcile(any());
    }
}
