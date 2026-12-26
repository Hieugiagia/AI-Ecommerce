package com.ecommerce.backend.modules.notification.repository;

import com.ecommerce.backend.modules.notification.entity.Notification;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface NotificationRepository
        extends JpaRepository<Notification, Long> {

    List<Notification> findByUserIdOrderByCreatedAtDescIdDesc(
            Long userId,
            Pageable pageable
    );

    Optional<Notification> findByIdAndUserId(
            Long id,
            Long userId
    );

    @Modifying
    @Query("""
            update Notification n
            set n.read = true
            where n.user.id = :userId
              and n.read = false
            """)
    int markAllRead(@Param("userId") Long userId);
}