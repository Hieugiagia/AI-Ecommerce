package com.ecommerce.backend.modules.product.controller;

import com.ecommerce.backend.modules.product.entity.ProductStatus;
import com.ecommerce.backend.modules.product.repository.ProductRepository;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import java.util.Map;
import java.util.UUID;

@RestController
@RequestMapping("/admin/inventory")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class InventoryController {
    private final ProductRepository products;
    private final JdbcTemplate db;

    @GetMapping("/{id}")
    public Map<String,Object> history(@PathVariable long id, @RequestParam(defaultValue="1") int page) {
        if (page < 1) throw new IllegalArgumentException("Trang không hợp lệ.");
        return Map.of("total",db.queryForObject("select count(*) from stock_movements where product_id=?",Long.class,id),
                "rows", db.queryForList("""
                        select id, previous_stock, stock, note, actor, created_at
                        from stock_movements where product_id=? order by id desc limit 20 offset ?
                        """,id,20L*(page-1)));
    }

    public record Receipt(@Min(1) @Max(1000000) int quantity, @NotBlank @Size(max=250) String note,
                          @NotNull UUID requestId) {}

    @PostMapping("/{id}")
    @Transactional
    public Map<String,Object> receive(@AuthenticationPrincipal String email, @PathVariable long id,
                                      @RequestBody @Valid Receipt receipt) {
        var product = products.findByIdForCheckout(id)
                .orElseThrow(() -> new IllegalArgumentException("Không tìm thấy sản phẩm."));
        var previous = db.queryForList("select * from stock_movements where request_id=?", receipt.requestId());
        if (!previous.isEmpty()) {
            var row = previous.get(0);
            if (!Long.valueOf(id).equals(row.get("product_id")) || !email.equals(row.get("actor"))
                    || !receipt.note().trim().equals(row.get("note"))
                    || receipt.quantity() != (int)row.get("stock") - (int)row.get("previous_stock"))
                throw new IllegalArgumentException("Mã nhập kho đã được sử dụng.");
            return Map.of("stock",product.getStock(),"duplicate",true);
        }
        db.queryForMap("""
                select set_config('zentro.note',?,true) as note, set_config('zentro.actor',?,true) as actor,
                       set_config('zentro.request_id',?,true) as request_id
                """,receipt.note().trim(),email,receipt.requestId().toString());
        product.setStock(Math.addExact(product.getStock(), receipt.quantity()));
        if (product.getStatus()==ProductStatus.OUT_OF_STOCK) product.setStatus(ProductStatus.PUBLISHED);
        products.saveAndFlush(product);
        db.queryForMap("""
                select set_config('zentro.note','',true) as note, set_config('zentro.actor','',true) as actor,
                       set_config('zentro.request_id','',true) as request_id
                """);
        return Map.of("stock",product.getStock(),"duplicate",false);
    }
}
