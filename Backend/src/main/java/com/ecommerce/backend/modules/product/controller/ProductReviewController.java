package com.ecommerce.backend.modules.product.controller;

import com.ecommerce.backend.modules.order.entity.OrderStatus;
import com.ecommerce.backend.modules.order.repository.OrderItemRepository;
import com.ecommerce.backend.modules.product.entity.ProductReview;
import com.ecommerce.backend.modules.product.entity.ProductStatus;
import com.ecommerce.backend.modules.product.repository.ProductRepository;
import com.ecommerce.backend.modules.product.repository.ProductReviewRepository;
import com.ecommerce.backend.modules.user.repository.UserRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import lombok.RequiredArgsConstructor;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/reviews")
@RequiredArgsConstructor
public class ProductReviewController {

    private final ProductReviewRepository reviewRepository;
    private final ProductRepository productRepository;
    private final OrderItemRepository orderItemRepository;
    private final UserRepository userRepository;

    public record ReviewRequest(
            @NotNull(message = "Vui lòng chọn số sao.")
            @Min(value = 1, message = "Số sao tối thiểu là 1.")
            @Max(value = 5, message = "Số sao tối đa là 5.")
            Integer rating,

            @NotBlank(message = "Vui lòng nhập nội dung đánh giá.")
            @Size(max = 1000, message = "Nội dung tối đa 1000 ký tự.")
            String comment
    ) {
    }

    public record ReviewResponse(
            Long id,
            Long productId,
            String author,
            Integer rating,
            String comment,
            LocalDateTime createdAt,
            boolean verifiedPurchase
    ) {
    }

    public record ReviewListResponse(
            List<ReviewResponse> reviews,
            long total,
            Double averageRating,
            int page,
            int totalPages
    ) {
    }

    @GetMapping("/product/{productId}")
    @Transactional(readOnly = true)
    public ReviewListResponse getReviews(
            @PathVariable Long productId,
            @RequestParam(defaultValue = "1") int page
    ) {
        if (productId == null || productId < 1 || page < 1) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Thông tin sản phẩm hoặc trang không hợp lệ."
            );
        }

        var product = productRepository.findById(productId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Không tìm thấy sản phẩm."
                ));

        // Cho xem đánh giá sản phẩm công khai hoặc tạm hết hàng.
        if (product.getStatus() != ProductStatus.PUBLISHED
                && product.getStatus() != ProductStatus.OUT_OF_STOCK) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Không tìm thấy sản phẩm."
            );
        }

        var result = reviewRepository
                .findByProductIdAndHiddenFalseOrderByCreatedAtDescIdDesc(
                        productId,
                        PageRequest.of(page - 1, 20)
                );

        Double rawAvg = result.getTotalElements() > 0
                ? reviewRepository.findAverageRatingByProductId(productId)
                : null;
        Double averageRating = rawAvg == null
                ? null
                : Math.round(rawAvg * 10.0) / 10.0;

        return new ReviewListResponse(
                result.getContent().stream()
                        .map(this::toResponse)
                        .toList(),
                result.getTotalElements(),
                averageRating,
                page,
                result.getTotalPages()
        );
    }

    @PostMapping("/product/{productId}")
    @Transactional
    public ResponseEntity<ReviewResponse> createReview(
            @AuthenticationPrincipal String email,
            @PathVariable Long productId,
            @Valid @RequestBody ReviewRequest request
    ) {
        if (email == null || email.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.UNAUTHORIZED,
                    "Vui lòng đăng nhập để đánh giá."
            );
        }

        if (productId == null || productId < 1) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Sản phẩm không hợp lệ."
            );
        }

        var user = userRepository.findByEmail(email)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.UNAUTHORIZED,
                        "Không tìm thấy tài khoản."
                ));

        var product = productRepository.findById(productId)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.NOT_FOUND,
                        "Không tìm thấy sản phẩm."
                ));

        if (product.getStatus() != ProductStatus.PUBLISHED
                && product.getStatus() != ProductStatus.OUT_OF_STOCK) {
            throw new ResponseStatusException(
                    HttpStatus.NOT_FOUND,
                    "Không tìm thấy sản phẩm."
            );
        }

        boolean purchased = orderItemRepository
                .existsByOrderUserIdAndProductIdAndOrderStatus(
                        user.getId(),
                        productId,
                        OrderStatus.DELIVERED
                );

        if (!purchased) {
            throw new ResponseStatusException(
                    HttpStatus.FORBIDDEN,
                    "Bạn cần nhận sản phẩm này trước khi đánh giá."
            );
        }

        if (reviewRepository.existsByUserIdAndProductId(
                user.getId(),
                productId
        )) {
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Bạn đã đánh giá sản phẩm này rồi."
            );
        }

        String comment = request.comment().trim();

        if (comment.isBlank()) {
            throw new ResponseStatusException(
                    HttpStatus.BAD_REQUEST,
                    "Vui lòng nhập nội dung đánh giá."
            );
        }

        var review = ProductReview.builder()
                .product(product)
                .user(user)
                .rating(request.rating())
                .comment(comment)
                .build();

        try {
            var saved = reviewRepository.saveAndFlush(review);

            return ResponseEntity
                    .status(HttpStatus.CREATED)
                    .body(toResponse(saved));
        } catch (DataIntegrityViolationException exception) {
            // Database là lớp bảo vệ cuối khi hai request gửi cùng lúc.
            throw new ResponseStatusException(
                    HttpStatus.CONFLICT,
                    "Không thể lưu đánh giá; vui lòng kiểm tra lại."
            );
        }
    }

    private ReviewResponse toResponse(ProductReview review) {
        return new ReviewResponse(
                review.getId(),
                review.getProduct().getId(),
                review.getUser().getFullName(),
                review.getRating(),
                review.getComment(),
                review.getCreatedAt(),
                true
        );
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<Map<String, String>> handleStatus(
            ResponseStatusException exception
    ) {
        return ResponseEntity
                .status(exception.getStatusCode())
                .body(Map.of(
                        "message",
                        exception.getReason() == null
                                ? "Không thể xử lý đánh giá."
                                : exception.getReason()
                ));
    }
}
