# 🛒 Zentro Store — AI E-Commerce Platform

Nền tảng thương mại điện tử thiết bị công nghệ chính hãng tích hợp **Trợ lý tư vấn AI (Gemini)**, **Thanh toán VietQR tự động (PayOS)**, **Voucher khuyến mãi**, **Thu cũ đổi mới (Trade-In)** và **Hệ thống quản trị Admin**.

---

## ✨ Tính năng nổi bật

### 🛍️ Phía Khách hàng (Storefront)
- **Khám phá & Mua sắm thông minh**: Tìm kiếm, lọc theo danh mục, khoảng giá, sắp xếp; xem chi tiết sản phẩm, lựa chọn phiên bản/màu sắc (SKU), đánh giá sao & bình luận thực tế.
- **Trợ lý AI tư vấn 24/7**: Chat trực tiếp với AI (Gemini) để gợi ý thiết bị theo nhu cầu, ngân sách, danh mục và trả về thẻ sản phẩm kèm tồn kho, giá bán trực tiếp.
- **Giỏ hàng & Sổ địa chỉ**: Đồng bộ giỏ hàng theo tài khoản, lưu nhiều địa chỉ giao hàng với bộ dữ liệu hành chính Việt Nam (34 tỉnh/thành, 3.321 phường/xã).
- **Voucher & Khuyến mãi**: Trang kho khuyến mãi, sao chép mã, xem trước mức giảm tại giỏ hàng/checkout, kiểm tra điều kiện đơn tối thiểu và tự động hoàn lượt khi hủy đơn.
- **Thanh toán linh hoạt & An toàn**:
  - **COD**: Thanh toán khi nhận hàng.
  - **VietQR (PayOS)**: Tạo mã thanh toán QR ngân hàng thật, xác thực chữ ký HMAC-SHA256, đồng bộ trạng thái & Webhook tự động.
  - **MoMo Sandbox**: Hỗ trợ cấu hình tùy chọn qua biến môi trường.
  - **Idempotent Checkout**: Chống tạo trùng đơn hàng khi bấm gửi lại hoặc mất kết nối mạng (`checkoutKey`).
- **Thu cũ đổi mới (Trade-In)**: Gửi yêu cầu định giá thiết bị cũ, theo dõi lịch sử & tiến độ xử lý.
- **Tài khoản & Thông báo**: Đăng ký/Đăng nhập JWT (Access + Refresh Token), khôi phục mật khẩu qua Email SMTP, nhận thông báo trạng thái đơn hàng, thanh toán và thu cũ đổi mới.

### 🛠️ Phía Quản trị (Admin Dashboard)
- **Tổng quan doanh thu**: Thống kê doanh thu thực nhận, biểu đồ hoạt động 14 ngày gần nhất, phân tách COD chờ thu và thanh toán online.
- **Quản lý Sản phẩm & Danh mục**: CRUD danh mục (bật/tắt trạng thái, kiểm tra ràng buộc sản phẩm trước khi xóa), quản lý sản phẩm, biến thể và lọc tồn kho thấp.
- **Quản lý Đơn hàng**: Theo dõi chi tiết từng đơn, kiểm tra trạng thái thanh toán online/COD và cập nhật luồng xử lý đơn hàng theo từng bước hợp lệ.
- **Quản lý Voucher, Trade-In & Khách hàng**: Phát hành/kiểm soát mã giảm giá, duyệt định giá thu cũ đổi mới kèm ghi chú cho khách, tra cứu thông tin khách hàng.

---

## 🧰 Công nghệ sử dụng

| Thành phần | Công nghệ & Thư viện |
| :--- | :--- |
| **Backend** | Java 17, Spring Boot 4.1.0 (WebMVC, Data JPA, Security, Validation, AMQP, Mail), JJWT 0.12.6 |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, React Router v7, Axios, Framer Motion, Lucide React, Oxlint |
| **Cơ sở dữ liệu & Hạ tầng** | PostgreSQL 16, Redis 7, RabbitMQ 3.13 (Docker Compose) |
| **Tích hợp bên ngoài** | Google Gemini API (AI Chat), PayOS API v2 (VietQR & Webhook), MoMo Sandbox, Gmail SMTP |

---

## 📁 Cấu trúc dự án

```text
AI-Ecommerce/
├── Backend/                                 # Spring Boot REST API (/api, port 5000)
│   └── src/main/java/com/ecommerce/backend/
│       ├── common/                          # Exception, ErrorCode, BaseEntity
│       ├── config/                          # SecurityConfig, CORS, JWT filter
│       └── modules/
│           ├── ai/                          # Trợ lý AI tư vấn sản phẩm (Gemini)
│           ├── auth/                        # Đăng nhập, đăng ký, JWT, quên mật khẩu
│           ├── notification/                # Thông báo đơn hàng, thanh toán, trade-in
│           ├── order/                       # Giỏ hàng, checkout, đơn hàng User & Admin
│           ├── payment/                     # PayOS (VietQR), MoMo Sandbox, thanh toán
│           ├── product/                     # Danh mục, sản phẩm, SKU, đánh giá
│           ├── promotion/                   # Quản lý & áp dụng mã giảm giá (Voucher)
│           ├── tradein/                     # Thu cũ đổi mới
│           └── user/                        # Tài khoản, sổ địa chỉ, quản lý khách hàng
├── Frontend/                                # React + Vite SPA (port 5173)
│   ├── src/
│   │   ├── components/                      # UI components, Admin sections, VoucherBox, Chat
│   │   ├── context/                         # AuthContext, CartContext
│   │   ├── layouts/                         # Storefront & AdminLayout
│   │   ├── pages/                           # Trang khách hàng & các trang /admin/*
│   │   └── services/                        # API clients & domain models/validators
│   └── tests/                               # Unit tests chạy bằng Node test runner
└── docker-compose.yml                       # PostgreSQL 16, Redis 7, RabbitMQ 3.13
```

---

