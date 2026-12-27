package com.ecommerce.backend.modules.product.controller;

import com.ecommerce.backend.modules.product.repository.ProductReviewRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.util.Map;

@RestController
@RequestMapping("/admin/reviews")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class AdminReviewController {
    private final ProductReviewRepository reviews;
    private final JdbcTemplate db;

    @GetMapping
    public Map<String,Object> list(@RequestParam(defaultValue="1") int page,
                                   @RequestParam(defaultValue="") String q,
                                   @RequestParam(required=false) Boolean hidden) {
        if (page < 1 || q.length() > 200) throw new IllegalArgumentException("Bộ lọc không hợp lệ.");
        String filter = """
                from product_reviews r join products p on p.id=r.product_id join users u on u.id=r.user_id
                where strpos(lower(concat_ws(' ',p.name,u.full_name,r.comment)),lower(?)) > 0
                and r.hidden = coalesce(cast(? as boolean),r.hidden)
                """;
        return Map.of("total", db.queryForObject("select count(*) "+filter, Long.class, q.trim(), hidden),
                "rows", db.queryForList("select r.id, p.name, u.full_name as author, r.rating, r.comment, r.hidden, r.created_at "
                        +filter+" order by r.id desc limit 20 offset ?", q.trim(), hidden, 20L*(page-1)));
    }

    public record Moderation(Boolean hidden) {}

    @PatchMapping("/{id}")
    @Transactional
    public Map<String,Object> moderate(@PathVariable long id, @RequestBody Moderation body) {
        if (body.hidden()==null) throw new IllegalArgumentException("Thiếu trạng thái đánh giá.");
        var review = reviews.findById(id).orElseThrow(() -> new IllegalArgumentException("Không tìm thấy đánh giá."));
        review.setHidden(body.hidden());
        return Map.of("id", id, "hidden", review.isHidden());
    }
}
