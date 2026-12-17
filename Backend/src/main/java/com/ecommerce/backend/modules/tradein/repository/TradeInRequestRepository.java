package com.ecommerce.backend.modules.tradein.repository;

import com.ecommerce.backend.modules.tradein.entity.TradeInRequest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

public interface TradeInRequestRepository
        extends JpaRepository<TradeInRequest, Long> {

    Page<TradeInRequest> findByUserIdOrderByIdDesc(
            Long userId,
            Pageable pageable
    );

    Page<TradeInRequest> findAllByOrderByIdDesc(
            Pageable pageable
    );
}