package com.ecommerce.backend.modules.promotion.repository;

import com.ecommerce.backend.modules.promotion.entity.Voucher;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

public interface VoucherRepository extends JpaRepository<Voucher, Long> {

    Optional<Voucher> findByCode(String code);

    boolean existsByCode(String code);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select v from Voucher v where v.code = :code")
    Optional<Voucher> findByCodeForUpdate(@Param("code") String code);

    @Query("""
            select v from Voucher v
            where v.active = true
              and v.startsAt <= :now
              and v.endsAt >= :now
              and v.usedCount < v.usageLimit
            order by v.discountAmount desc, v.id desc
            """)
    List<Voucher> findActiveAvailable(@Param("now") LocalDateTime now);
}