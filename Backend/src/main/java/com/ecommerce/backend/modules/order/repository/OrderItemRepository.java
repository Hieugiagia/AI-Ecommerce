package com.ecommerce.backend.modules.order.repository;

import com.ecommerce.backend.modules.order.entity.OrderItem;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import com.ecommerce.backend.modules.order.entity.OrderStatus;

import java.util.List;

@Repository
public interface OrderItemRepository extends JpaRepository<OrderItem, Long> {
    List<OrderItem> findByOrderId(Long orderId);

    boolean existsByOrderUserIdAndProductIdAndOrderStatus(
            Long userId,
            Long productId,
            OrderStatus status
    );
}

