package com.ecommerce.backend.modules.payment.entity;

public enum PaymentMethod {
    COD,             // Tiền mặt khi nhận hàng
    VNPAY,           // Cổng VNPay
    MOMO,            // Ví MoMo
    PAYOS,           // VietQR qua PayOS
    BANK_TRANSFER
}
