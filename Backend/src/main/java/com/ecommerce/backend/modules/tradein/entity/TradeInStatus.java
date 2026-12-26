package com.ecommerce.backend.modules.tradein.entity;

public enum TradeInStatus {
    PENDING,   // Chờ cửa hàng xử lý
    CONTACTED, // Đã liên hệ khách
    COMPLETED, // Đã xử lý xong
    CANCELLED  // Đã hủy
}