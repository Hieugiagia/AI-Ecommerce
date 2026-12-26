package com.ecommerce.backend.modules.product.repository;

import com.ecommerce.backend.modules.product.entity.ProductReview;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProductReviewRepository
        extends JpaRepository<ProductReview, Long> {

    boolean existsByUserIdAndProductId(Long userId, Long productId);

    Page<ProductReview> findByProductIdOrderByCreatedAtDescIdDesc(
            Long productId,
            Pageable pageable
    );

    @Query("select avg(r.rating) from ProductReview r where r.product.id = :productId")
    Double findAverageRatingByProductId(@Param("productId") Long productId);
}