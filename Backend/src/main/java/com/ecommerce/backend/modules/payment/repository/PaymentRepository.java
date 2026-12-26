package com.ecommerce.backend.modules.payment.repository;

import com.ecommerce.backend.modules.payment.entity.Payment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;
import java.util.List;
import java.time.LocalDateTime;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import com.ecommerce.backend.modules.payment.entity.PaymentMethod;

@Repository
public interface PaymentRepository extends JpaRepository<Payment, Long> {
    //tim thong tin thanh toan theo ma don hang
    Optional<Payment> findByOrderId(Long orderId);

    //dung khi webhook / ipn cua VNPay goi ve de tra cuu theo ma giao dich
    Optional<Payment> findByTransactionCode(String transactionCode);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("""
        select p
        from Payment p
        where p.order.id = :orderId
        """)
    Optional<Payment> findByOrderIdForUpdate(@Param("orderId") Long orderId);

    @Query("select p.order.orderCode from Payment p where p.payosOrderCode = :code")
    Optional<String> findOrderCodeByPayosCode(@Param("code") Long code);

    @Query("""
        select p from Payment p join fetch p.order o
        where p.status = PENDING and o.status = PENDING
        and p.paymentMethod in (PAYOS, MOMO)
        order by p.createdAt, p.id
        """)
    Page<Payment> pendingOnline(Pageable pageable);

    @Query("""
        select p.order.orderCode from Payment p
        where p.status = PENDING and p.order.status = PENDING
        and p.paymentMethod in :methods
        and coalesce(p.momoStartedAt, p.payosStartedAt) <= :before
        and (p.reconciliationCheckedAt is null or p.reconciliationCheckedAt <= :before)
        order by p.reconciliationCheckedAt asc nulls first, p.id
        """)
    List<String> dueForReconciliation(@Param("methods") List<PaymentMethod> methods,
                                     @Param("before") LocalDateTime before, Pageable pageable);
}
