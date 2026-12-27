package com.ecommerce.backend.modules.order.controller;

import lombok.RequiredArgsConstructor;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import java.time.LocalDate;
import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/admin/revenue")
@PreAuthorize("hasRole('ADMIN')")
@RequiredArgsConstructor
public class RevenueController {
    private final JdbcTemplate db;
    public enum Period { DAY, MONTH, YEAR }

    @GetMapping("/summary")
    public Map<String,Object> summary() {
        // Aggregate items separately so that a multi-item order contributes its total only once.
        var totals = db.queryForMap("""
                with sales as (
                    select o.id, o.total_amount, o.total_amount-coalesce(o.shipping_fee,0) net,
                           o.status='DELIVERED' and p.status='SUCCESS' completed,
                           o.status in ('PENDING','CONFIRMED','PROCESSING','SHIPPED')
                               and p.status='PENDING' and p.payment_method='COD' pending
                    from orders o join payments p on p.order_id=o.id
                )
                select coalesce(sum(net) filter(where completed),0) revenue,
                       count(*) filter(where completed) as "completedOrders",
                       avg(net) filter(where completed) as "averageOrder",
                       count(*) filter(where pending) as "pendingOrders",
                       coalesce(sum(total_amount) filter(where pending),0) as "pendingCollection",
                       (select coalesce(sum(i.quantity),0) from order_items i
                        join sales s on s.id=i.order_id where s.completed) as "unitsSold"
                from sales
                """);
        var activity = db.queryForList("""
                select to_char(created_at,'YYYY-MM-DD') as date, count(*) as count
                from orders where created_at >= ? group by 1
                """,LocalDate.now(java.time.ZoneId.of("Asia/Ho_Chi_Minh")).minusDays(13));
        return Map.of("sales",totals,"activity",activity);
    }

    @GetMapping
    public List<Map<String,Object>> report(@RequestParam Period period,
                                           @RequestParam(required=false) LocalDate from,
                                           @RequestParam(required=false) LocalDate to) {
        if (from != null && to != null && from.isAfter(to))
            throw new IllegalArgumentException("Khoảng ngày không hợp lệ.");
        // Cohort by order creation date. total_amount already includes the voucher deduction.
        return db.queryForList("""
                select to_char(date_trunc(?,o.created_at),'YYYY-MM-DD') as period,
                       count(*) as orders, sum(coalesce(o.discount_amount,0)) as discount,
                       sum(coalesce(o.shipping_fee,0)) as shipping,
                       sum(o.total_amount-coalesce(o.shipping_fee,0)) as revenue,
                       sum(o.total_amount) as collected
                from orders o join payments p on p.order_id=o.id
                where o.status='DELIVERED' and p.status='SUCCESS'
                  and o.created_at >= coalesce(cast(? as date), '-infinity'::date)
                  and o.created_at < coalesce(cast(? as date)+1, 'infinity'::date)
                group by 1 order by 1 desc
                """, period.name(), from, to);
    }
}
