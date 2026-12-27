package com.ecommerce.backend.modules.product.service;

import lombok.RequiredArgsConstructor;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
@RequiredArgsConstructor
public class StockJournal implements ApplicationRunner {
    private final JdbcTemplate db;

    // PostgreSQL captures changes from checkout, cancellations and product edits in their own transaction.
    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        db.execute("""
                create table if not exists stock_movements (
                  id bigserial primary key, product_id bigint not null, name text not null,
                  previous_stock integer not null, stock integer not null, note text not null,
                  actor text, request_id uuid unique, created_at timestamptz not null default now()
                )
                """);
        db.execute("create index if not exists stock_by_product on stock_movements(product_id,id desc)");
        db.execute("""
                create or replace function zentro_record_stock() returns trigger language plpgsql as $$
                begin
                  if TG_OP = 'INSERT' or old.stock is distinct from new.stock then
                    insert into stock_movements(product_id,name,previous_stock,stock,note,actor,request_id)
                    values (new.id,new.name,coalesce(old.stock,0),new.stock,
                      coalesce(nullif(current_setting('zentro.note',true),''),
                        case when TG_OP='INSERT' then 'Khởi tạo'
                             when new.stock>old.stock then 'Tăng tồn' else 'Giảm tồn' end),
                      nullif(current_setting('zentro.actor',true),''),
                      nullif(current_setting('zentro.request_id',true),'')::uuid);
                  end if;
                  return new;
                end $$
                """);
        db.execute("""
                create or replace trigger zentro_stock_change after insert or update of stock on products
                for each row execute function zentro_record_stock()
                """);
    }
}
