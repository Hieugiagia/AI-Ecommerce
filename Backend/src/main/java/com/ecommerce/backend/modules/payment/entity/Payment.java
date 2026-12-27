package com.ecommerce.backend.modules.payment.entity;

import com.ecommerce.backend.common.entity.BaseEntity;
import com.ecommerce.backend.modules.order.entity.Order;
import jakarta.persistence.*;
import lombok.*;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "payments")
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
public class Payment extends BaseEntity {
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_id",nullable = false,unique = true)
    private Order order;

    @Column(name = "tracsaction_code",unique = true,length = 100)
    private String transactionCode;
    @Enumerated(EnumType.STRING)
    @Column(name = "payment_method",nullable = false,length = 30)
    private PaymentMethod paymentMethod;

    @Column(name = "amount", nullable = false, precision = 15, scale = 2)
    private BigDecimal amount;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 30)
    @Builder.Default
    private PaymentStatus status = PaymentStatus.PENDING;

    @Column(name = "paid_at")
    private LocalDateTime paidAt;

    @Column(name = "momo_request_id", unique = true, length = 36)
    private String momoRequestId;

    @Column(name = "momo_pay_url", length = 2048)
    private String momoPayUrl;

    @Column(name = "momo_redirect_url", length = 2048)
    private String momoRedirectUrl;

    @Column(name = "momo_ipn_url", length = 2048)
    private String momoIpnUrl;

    @Column(name = "momo_started_at")
    private LocalDateTime momoStartedAt;

    @Column(name = "payos_order_code", unique = true)
    private Long payosOrderCode;

    @Column(name = "payos_payment_link_id", length = 100)
    private String payosPaymentLinkId;

    @Column(name = "payos_checkout_url", length = 2048)
    private String payosCheckoutUrl;

    @Column(name = "payos_qr_code", length = 2048)
    private String payosQrCode;

    @Column(name = "payos_started_at")
    private LocalDateTime payosStartedAt;

    @Column(name = "reconciliation_checked_at")
    private LocalDateTime reconciliationCheckedAt;

    @Column(name = "reconciliation_issue", length = 24)
    private String reconciliationIssue;
}
