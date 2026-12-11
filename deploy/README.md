# Cập nhật Hải Premium tự động trên iNET

VPS kiểm tra nhánh `main` mỗi 2 phút bằng systemd timer. Không cần GitHub Actions, mở cổng mới hay cấp mật khẩu root cho GitHub. Chỉ cho người tin cậy quyền push vào main: mã nguồn được chạy với tài khoản quản trị VPS hiện tại.

## 1. Trên máy Windows

Hai file `.env` hiện được Git theo dõi dù đã có `.gitignore`. Bỏ theo dõi (không xóa bản local) rồi commit cấu hình triển khai:

```powershell
git rm --cached -- backend/.env frontend/.env
git add -- .gitignore .gitattributes backend/.env.example backend/src/config.js deploy
git commit -m "Configure automatic VPS deployments"
git push origin main
```

Không push token, mật khẩu, file backup hay dữ liệu riêng tư. Nếu đã từng commit bí mật, cần thay khóa/mật khẩu bị lộ; bỏ theo dõi không xóa lịch sử Git.

## 2. Trên OneDash Terminal

Tạo một khóa riêng cho repository (không ghi đè khóa đang dùng):

```bash
ssh-keygen -t ed25519 -f /root/.ssh/haipremium-deploy -C haipremium-vps -N ''
cat /root/.ssh/haipremium-deploy.pub
```

Vào GitHub repository → Settings → Deploy keys → Add deploy key. Dán duy nhất nội dung file `.pub`, không bật Allow write access. Không chia sẻ private key. Khi kết nối SSH lần đầu, xác minh fingerprint máy chủ GitHub theo tài liệu chính thức.

```bash
git clone -b main -c 'core.sshCommand=ssh -i /root/.ssh/haipremium-deploy -o IdentitiesOnly=yes' git@github.com:chutieuminh/haipremium.git /opt/haipremium-source
```

Mở `/opt/haipremium/backend/.env` và thêm `DB_SOCKET_PATH=/var/run/mysqld/mysqld.sock` (đúng đường dẫn `SELECT @@socket` đã kiểm tra). Giữ nguyên toàn bộ các khóa khác, nhất là `GOOGLE_CLIENT_ID`, JWT, inventory, Telegram và MySQL password. Nếu đã có DB_SOCKET_PATH thì sửa dòng hiện có.

## 3. Kiểm tra một lần trước khi bật tự động

```bash
install -m 700 /opt/haipremium-source/deploy/update-vps.sh /usr/local/sbin/haipremium-update
/usr/local/sbin/haipremium-update
```

Chỉ bật timer nếu thấy `Deployed ...` và website hoạt động. Nếu lỗi audit dependency, đồng bộ package.json và package-lock.json đã được vá từ VPS về source, review và push lại. Không dùng `npm audit fix --force`. Script dùng lại lockfile đã vá trên VPS khi nhóm dependency không đổi, build frontend với API cùng domain và Google Client ID hiện có. Nó giữ `.env`, uploads, backups, database, Nginx và SSL. Nếu health check thất bại sau swap, nó cố khôi phục mã nguồn và thư viện cũ. Đây không phải rollback database; nếu một phiên bản cần migration, sao lưu và chạy migration có kiểm soát trước.

```bash
install -m 644 /opt/haipremium-source/deploy/haipremium-deploy.service /etc/systemd/system/
install -m 644 /opt/haipremium-source/deploy/haipremium-deploy.timer /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now haipremium-deploy.timer
systemctl list-timers haipremium-deploy.timer
```

## 4. Sử dụng hằng ngày

Sửa code, kiểm thử, commit các file nguồn cần thiết rồi `git push origin main`. VPS sẽ kiểm tra và tự cập nhật khi có commit mới. Xem log:

```bash
journalctl -u haipremium-deploy.service -n 80 --no-pager
pm2 status
```

Tắt tự động: `systemctl disable --now haipremium-deploy.timer`. Một phiên bản ứng dụng trước đó được giữ tại `/var/lib/haipremium-deploy/previous`; không chứa dữ liệu khách hàng. Script đã cài ở `/usr/local/sbin` không tự ghi đè khi push. Nếu cần chỉnh chính script hoặc timer, review rồi cài lại thủ công.
