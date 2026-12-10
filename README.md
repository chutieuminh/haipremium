# Hải Premium

Website bán sản phẩm số: React/Vite, Node.js/Express và MySQL.

## Tìm mã nguồn

| Phần cần sửa | Thư mục |
| --- | --- |
| Tuyến trang, quyền truy cập, cuộn trang | `frontend/src/app/` |
| Cửa hàng, tài khoản, gia hạn, thanh toán và quản trị | `frontend/src/features/` |
| Kết nối API, phiên đăng nhập và đường dẫn ảnh | `frontend/src/services/api/` |
| Giao diện màu xanh theo từng màn | `frontend/src/styles/themes/cerulean/` |
| Tuyến API và nghiệp vụ | `backend/src/modules/` |
| Middleware HTTP, hàm dùng chung và model | `backend/src/http/`, `backend/src/common/`, `backend/src/models/` |
| Tạo bảng mới và cập nhật database hiện có | `database/`, `backend/src/scripts/` |

## Yêu cầu

- Node.js 20+ và npm 10+
- MySQL 8.0.16+

## Cài đặt lần đầu

Tại thư mục gốc dự án:

```bash
npm install
npm run install-all
```

Tạo database mới bằng cách chạy `database/empty-schema.sql` trong MySQL Workbench. File này chỉ tạo cấu trúc bảng, không chứa dữ liệu sản phẩm hay tài khoản.

Nếu dùng database đã có, sao lưu trước rồi kiểm tra và áp dụng cập nhật cấu trúc:

```bash
npm --prefix backend run db:check
npm --prefix backend run db:migrate
```

## Cấu hình môi trường

Tạo file local từ mẫu (chỉ làm lần đầu):

```powershell
Copy-Item backend/.env.example backend/.env.local
Copy-Item frontend/.env.example frontend/.env.local
```

### Backend — `backend/.env.local`

```env
NODE_ENV=development
PORT=5050
FRONTEND_URL=http://localhost:5173

DB_HOST=localhost
DB_PORT=3306
DB_NAME=haipremium
DB_USER=root
DB_PASSWORD=mat_khau_mysql
DB_LOGGING=false

JWT_ACCESS_SECRET=
JWT_REFRESH_SECRET=
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
INVENTORY_ENCRYPTION_KEY=
UPLOAD_DIR=uploads
ORDER_RESERVATION_HOURS=24
TRUST_PROXY=0

SEED_ADMIN_EMAIL=
SEED_ADMIN_PASSWORD=
```

Điền thông tin MySQL. Các khóa JWT và mã hóa có giá trị mặc định cho môi trường phát triển; khi chạy production, đặt cả ba khóa `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `INVENTORY_ENCRYPTION_KEY` thành chuỗi bí mật tối thiểu 32 ký tự. `SEED_ADMIN_EMAIL` và `SEED_ADMIN_PASSWORD` chỉ dùng khi tạo admin ban đầu.

### Frontend — `frontend/.env.local`

```env
VITE_API_URL=/api/v1
```

Vite chuyển tiếp `/api` và `/uploads` tới backend ở cổng `5050`. Nếu đổi cổng backend, cập nhật địa chỉ proxy trong `frontend/vite.config.js` cho khớp.

## Chạy dự án

```bash
npm run dev
```

- Cửa hàng: http://localhost:5173
- Trang quản trị: http://localhost:5173/admin
- API: http://localhost:5050/api/v1
- Kiểm tra API: http://localhost:5050/api/v1/health

Tạo admin ban đầu: điền `SEED_ADMIN_EMAIL` và `SEED_ADMIN_PASSWORD` trong backend env, sau đó chạy một lần:

```bash
npm --prefix backend run bootstrap-admin
```

## Lệnh khác

```bash
npm run build                 # build frontend
npm run start                 # chạy backend
npm --prefix backend test     # kiểm tra backend
npm --prefix frontend test    # kiểm tra frontend
```

Không commit file `.env`/`.env.local`, thông tin đăng nhập MySQL, khóa bí mật hoặc dữ liệu khách hàng.
