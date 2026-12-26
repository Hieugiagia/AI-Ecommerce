package com.ecommerce.backend.modules.payment.service;

import jakarta.persistence.EntityManager;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.function.Supplier;

@Component
@RequiredArgsConstructor
class PaymentTransactions {
    private final PlatformTransactionManager manager;
    private final EntityManager entityManager;

    <T> T run(Supplier<T> action) {
        return new TransactionTemplate(manager).execute(status -> {
            // OpenEntityManagerInView can retain the pre-query snapshot while the gateway
            // is responding. Reload under the DB locks in each new transaction.
            if (status.isNewTransaction()) entityManager.clear();
            return action.get();
        });
    }
}
