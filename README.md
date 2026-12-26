# Zentro Store

## Chạy trên Windows

Mở terminal PowerShell tại thư mục chứa `docker-compose.yml` và chạy một lệnh

```powershell
.\dev.cmd
```

Giữ terminal mở. Khi thấy **Zentro Store đã sẵn sàng**, vào [trang chủ](http://localhost:5173). Script tự mở Docker Desktop nếu cần, dùng lại các volume của Compose, đợi PostgreSQL, Redis và RabbitMQ, rồi chạy Spring Boot bằng Maven Wrapper và Frontend bằng Vite.

- Nhấn **Ctrl+C** để dừng FE và BE. Nếu Windows hỏi `Terminate batch job (Y/N)?`, chọn `Y`.
- Muốn dừng cả ba dịch vụ Docker sau đó, chạy `docker compose stop`. Dữ liệu vẫn được giữ.
- Muốn kiểm tra nhanh, chạy `.\dev.cmd -Check`. Sau khi [API danh mục](http://localhost:5000/api/categories) và trang chủ trả HTTP 200, script tự dừng FE và BE.

## Cấu hình lần đầu

- Cài Docker Desktop có lệnh `docker desktop start`, JDK 21 và Node.js 24 kèm npm. Maven Wrapper đã có trong dự án. Khi chưa có Vite, script chạy `npm ci` trong Frontend.
- Script đọc biến cho BE từ cấu hình **BackendApplication** trong `Backend/.idea/workspace.xml`. Có thể đóng IntelliJ. Biến đã đặt trong terminal được ưu tiên. Nếu thiếu `MAIL_USERNAME` hoặc `MAIL_PASSWORD`, đặt trong **Run → Edit Configurations → BackendApplication → Environment variables** rồi lưu. Không commit khóa hoặc mật khẩu.
- Nếu cổng 5000 hoặc 5173 đang bận, dừng phiên chạy cũ trước khi chạy lại.
- Script không mở đường hầm công khai. Khi cần nhận webhook thanh toán qua ngrok, chạy riêng `ngrok http 5000` và kiểm tra tên miền callback đã cấu hình.
