# Hướng Dẫn Đưa Trang Trại T&P Lên Cloud Miễn Phí 24/7 (Render Free + Turso SQLite) — v6.28.0

Sau khi làm xong 3 bước (~5 phút, **0 đồng/tháng**, **không cần thẻ tín dụng**):
- **1 link HTTPS riêng cố định** (VD `https://trang-trai-tp.onrender.com`).
- **Tắt máy tính ở nhà vẫn vào được** bằng nhiều điện thoại trên WiFi / 4G / 5G.
- **Dữ liệu thông nhau hoàn toàn** giữa máy tính & mọi điện thoại (lưu vĩnh viễn trên **Turso Cloud SQLite** + **bản sao lưu JSON `snapshot_blobs`** ngay trong DB Cloud). Gồm cả **bản vẽ hệ thống tưới** (`irrigation_plans`: phương án, bơm, van, ống chính/nhánh/SUB-, béc).
- **1 mã PIN duy nhất** do bạn tự chọn (đăng nhập 1 lần lưu cookie HttpOnly + Secure 7 ngày).
- **Bảo mật API mặc định:** FastAPI `/docs`, `/redoc`, `/openapi.json` đã **tắt mặc định** trên môi trường chia sẻ (`TP_ENABLE_FASTAPI_DOCS=0`); `/api/docs` chỉ mở cho **`ADMIN`**.

---

## Bước 1 — Tạo cơ sở dữ liệu miễn phí trên **Turso** (2 phút)
1. Vào **https://turso.tech** → đăng nhập miễn phí bằng **GitHub**.
2. Bấm **Create Database**:
   - Tên: `trang-trai-tp`
   - Region: chọn gần Việt Nam nhất (VD **Singapore / `sin`** hoặc Tokyo).
3. Sao chép 2 thông tin:
   - **`TURSO_DATABASE_URL`** (dạng `libsql://trang-trai-tp-xxx.turso.io`)
   - **`TURSO_AUTH_TOKEN`** (bấm **Generate Token → Read & Write**)

## Bước 2 — Đẩy dữ liệu hiện tại của bạn lên **Turso Cloud** (1 phút)
1. Mở file `.env` (sao chép từ `.env.example`) và điền tạm 2 dòng vừa lấy:
   ```env
   TURSO_DATABASE_URL=libsql://...
   TURSO_AUTH_TOKEN=eyJ...
   ```
   *(File `.env` đã nằm trong `.gitignore`, KHÔNG bao giờ bị commit hay đưa lên GitHub!)*
2. Chạy lệnh kiểm tra đẩy dữ liệu (có đối chiếu số dòng 100%):
   ```cmd
   python scripts\sync_db_to_turso.py --push
   ```
   Toàn bộ khu đất, hàng cây, danh mục, cây ghim, chi phí, thu hoạch, nhập/xuất kho, khấu hao, phương án tưới (`irrigation_plans`) và các bản sao lưu JSON sẽ được đưa lên Turso Cloud!

## Bước 3 — Đưa mã nguồn lên **GitHub Private** & triển khai lên **Render Free** (2 phút)
1. Tạo 1 repository **Private** trên GitHub (VD `trang-trai-tp`), rồi đẩy mã nguồn lên *(nhờ `.gitignore`, các file mật `.env`, `data/security.json`, `*.enc`, `exports/` sẽ KHÔNG bị đẩy lên)*.
2. Vào **https://render.com** → đăng nhập bằng GitHub → **New → Blueprint** (hoặc **Web Service**) → chọn repo `trang-trai-tp`.
   - Render sẽ tự đọc **`render.yaml`** có sẵn.
3. Điền **các biến môi trường** do bạn tự chọn:
   - **`APP_PIN`**: Mã PIN duy nhất của bạn (VD `202768`, ai có mã này mới mở được!).
   - **`APP_SECRET`** *(khuyên đặt)*: Chuỗi ngẫu nhiên cố định để giữ nguyên phiên đăng nhập khi Render khởi động lại.
   - **`TURSO_DATABASE_URL`**: Dán link Turso ở Bước 1.
   - **`TURSO_AUTH_TOKEN`**: Dán token Turso ở Bước 1.
   - *(Tùy chọn)* **`TP_BACKUP_PASSWORD`**: Mật khẩu mã hóa sao lưu (≥ 6 ký tự).
   - *(Không cần đặt trên Cloud)* **`TP_ENABLE_FASTAPI_DOCS=0`** (chỉ bật `=1` khi dev local cần Swagger).
4. Bấm **Apply / Create Web Service** → đợi khoảng 2 phút, bạn nhận ngay **link HTTPS riêng cố định** `https://trang-trai-tp.onrender.com`!

---

## Sao lưu định kỳ để **không bao giờ mất dữ liệu**
1. **Trên giao diện web:** Bấm nhãn phiên bản góc dưới trái (`v6.28.0`) → **`💾 Tạo Bản Sao Lưu Mới`** (lưu luôn vào bảng **`snapshot_blobs`** trên Turso Cloud, **không bị mất** khi Render Free khởi động lại!) hoặc **`🔐 Sao lưu mã hóa`**.
2. **Tải bản sao lưu toàn bộ DB Cloud về máy tính** (chạy định kỳ mỗi tuần/tháng):
   ```cmd
   python scripts\sync_db_to_turso.py --pull
   ```
   File sao lưu được lưu an toàn tại `backups\turso_backup_YYYYMMDD_HHMMSS.db` kèm kiểm tra `PRAGMA integrity_check = ok`.
3. **Diễn tập khôi phục định kỳ:** Chạy `dien_tap_khoi_phuc.bat` để thử khôi phục cả **15 bảng** vào SQLite tạm (không chạm dữ liệu thật).

## Lưu ý gói **Render Free**
- Render Free tự "ngủ" sau 15 phút không ai mở (lần mở đầu sau khi ngủ mất ~30–50 giây để thức dậy, dữ liệu vẫn nguyên vẹn 100% nhờ Turso Cloud).
- Lưu ý: Ổ đĩa tạm của Render Free sẽ reset khi deploy/restart — mọi dữ liệu chính đã nằm trên Turso Cloud (`snapshot_blobs`, `irrigation_plans`, v.v.); các file `.tpbak.enc` trên ổ cục bộ nếu cần giữ lâu nên tải về máy tính.
- Nếu muốn mở lúc nào cũng nhanh tức thì: đăng ký miễn phí **https://uptimerobot.com** → thêm Monitor `HTTP(s)` trỏ tới `https://<link-của-bạn>/api/health` chu kỳ **10–14 phút**.
