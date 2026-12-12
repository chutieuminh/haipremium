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
RESEND_API_KEY=
PASSWORD_RESET_EMAIL_FROM=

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

Để gửi email đặt lại mật khẩu, cấu hình `RESEND_API_KEY` và `PASSWORD_RESET_EMAIL_FROM` ở backend; địa chỉ người gửi cần được xác minh với Resend. Liên kết đặt lại có hiệu lực 60 phút và chỉ dùng được một lần.


### Production data and notifications

- Existing databases receive additive order-item snapshot and Telegram queue columns automatically on backend startup. Existing orders remain intact; old orders without snapshots use their original package name and available historical metadata as a best-effort fallback.
- On Railway, mount a persistent volume (for example at /data), then configure UPLOAD_DIR=/data/uploads. Keep the same volume across deployments. Existing images in ephemeral storage must be copied before switching storage; do not delete historic uploads blindly.
- Customer order Telegram alerts are persisted with the order and retried with exponential backoff; configure TELEGRAM_BOT_TOKEN and TELEGRAM_CHAT_ID. Delivery is at-least-once, so rare duplicate notifications may occur after a network timeout. Admin can identify duplicates by order code.
- Admin tables use server-side filtering, sorting, aggregate counts and 30-row pagination. Product/package lists needed by the creation forms are loaded separately.

- New deliveries persist activatedAt, expiresAt and warrantyExpiresAt per order item. Administrators may enter the actual provider expiry at delivery; renewal defaults to adding the new term to the later of activation or the previous expiry. Previously completed orders without official dates use estimated historical terms (no destructive backfill).


### Admin operations

- The admin services workspace lists current completed service items, official expiry, warranty and pending renewals. Old items without confirmed dates are marked unknown rather than counted as active.
- Package costPrice is optional and copied into unitCostSnapshot on new orders. Finance reports include only completed orders, distinguish unknown costs, support additional expenses and CSV export. Cost fields and internal customer notes are never exposed to customer/public responses.
- Admin settings include audit logs and current session management; revoking other sessions does not revoke the current one.
- All new database fields and indexes are additive on startup. Keep a backup before production deployment; do not recreate the database.

### Google sign-in

- Create a Web application OAuth client in Google Auth Platform. Add http://localhost, http://localhost:5173 and the production frontend origin under Authorized JavaScript origins. The JavaScript popup callback does not require a redirect URI or client secret.
- Set GOOGLE_CLIENT_ID on the backend (including Railway) and VITE_GOOGLE_CLIENT_ID on the frontend (including the build environment on Netlify or local Vite). Both must contain the same public OAuth client ID. Restart the backend and rebuild the frontend after changing them.
- Use Audience > Test users if the OAuth project is in testing, then publish the app when ready for public use.
- The backend verifies Google's signed ID token with Google's current public keys and validates the audience, issuer, expiration and verified email before issuing its own session. Existing customers must confirm their password before linking Google; new accounts require phone and terms acceptance. Google-only accounts use Google to sign in; administrator and blocked accounts cannot sign in via Google.
- The database receives a nullable unique googleSubject column automatically on startup; do not reimport or reset existing customer data.
- If a client secret was disclosed, rotate and disable the old secret in Google Auth Platform. It is not used by this integration.

### Admin and Super Admin security

- A database admin with explicitly NULL adminPermissions is a Super Admin (legacy admin accounts therefore retain full access; review their membership). Missing/undefined permission data never grants full access.
- Every admin creation/promotion, permission or status update, password reset, session kick, demotion and emergency update requires the acting Super Admin's password. Invalid confirmation returns 422 without invalidating the login session; failures are throttled per account.
- Promotion of a Google-linked customer requires a new password, removes Google linkage and revokes old sessions. Permission changes, password changes and account blocking revoke existing sessions.
- Order staff can manage sales but cannot read or edit cost snapshots/extra expenses without the finance permission. Package managers can manage package cost; dashboard users without finance cannot view profit.
- Maintenance/registration controls fail closed if their state cannot be read. Changes may take up to the five-second backend cache TTL to appear on other instances.
- Audit logs include role at the time of new events; older records may be classified by current user role. Production database concurrency and deployment should be tested separately.

### Super Admin system tools

- System health checks the API, MySQL and persistent backup storage. The health screen itself requires an authenticated session; if the database is unreachable, it may be unavailable.
- Configure BACKUP_DIR=/data/backups on the Railway persistent volume, separate from UPLOAD_DIR. Manual backups contain base-table definitions and rows, encrypted with AES-256-GCM using a separate passphrase (at least 12 characters). Download copies off-server and retain the passphrase securely. Limit: 20 archives, 32 MiB uncompressed SQL per archive. External uploads, environment variables, database views, triggers, routines and events are not included. Back up these separately. There is no automatic restore or scheduled backup.
- To recover, set BACKUP_PASSWORD locally, then run `node backend/src/scripts/decrypt-backup.js INPUT.hpbackup OUTPUT.sql`. Import the resulting private SQL into an empty test database first and verify it, never overwrite production blindly. Keep the original INVENTORY_ENCRYPTION_KEY for encrypted records.
- Integrations shows Google and Telegram configuration status without displaying secrets. Connection checks are read-only; Telegram does not send a test message.
- Admin two-factor authentication is opt-in, requires INVENTORY_ENCRYPTION_KEY, and supports authenticator apps and eight one-time recovery codes. Store recovery codes securely. Do not change the encryption key without a migration. Enabling or disabling 2FA revokes other sessions; the current session remains active.
- Super Admin can also select Decrypt in the backup history and confirm both the backup passphrase and account password to download SQL. Decryption occurs on the backend over HTTPS; the plaintext is not written to disk or cached. Use the offline CLI if you need purely local decryption.
- Integration management uses Super Admin password confirmation; Telegram settings pause matching order queues, and failed events can be rescheduled. Delivery is at least once (network failures may cause rare duplicates). Google login/registration controls are enforced by backend; password recovery with an existing Google link remains available. The integration dashboard uses recent 24-hour audit counts, the latest 50 entries and 30 linked accounts, not lifetime totals.
