# Trang trại T&P — Hệ Thống Quản Lý Trang Trại Thông Minh 5D (v6.28.0)

Ứng dụng web quản lý trang trại cà phê, hồ tiêu, sầu riêng, cau & cây ăn trái xen canh tích hợp bản đồ địa hình 5D (**Three.js**: địa hình Google Maps đất đỏ Bazan, `Đi dạo 5D` Street View, `Tới hàng cây`, **`📍 Ghim cây` tự do**, **khoảng cách hàng/cây, `🧮 Dự trù vật tư` & khấu hao TSCĐ nhiều năm**) theo 27 mốc GPS thực địa (`2.87 ha`, `66` hàng cây: 31 hàng cà già, 16 hàng cà trung, 19 hàng cà nhỏ).

- **Hoạt động offline-ready:** Thư viện 3D & biểu đồ đã đóng gói sẵn trong `static/vendor/` (không cần Node.js hay CDN ngoài).
- **Bảo toàn dữ liệu tuyệt đối:** Mọi chỉnh sửa (số lượng cây từng hàng, **cây ghim thêm trên bản đồ**, danh mục, chi phí, thu hoạch, vật tư, cảnh báo sâu bệnh) đều được lưu trực tiếp vào **`data/farm_management.db`** và sao lưu JSON đầy đủ trong **`snapshots/`**.

---

## 1. Chuyển sang máy tính mới (Cần Internet lần đầu)
1. **Giải nén** file `.zip` ra một thư mục bất kỳ (ví dụ `D:\TrangTraiTP`).
2. Bấm đúp **`cai_dat_lan_dau.bat`** *(tự động cài Python 3.12 nếu máy chưa có, cài đủ thư viện từ `requirements.txt`, tạo nút tắt biểu tượng xanh **`Trang trại T&P`** ngoài Desktop + **`Mở Trang trại T&P`** ngay trong thư mục, và mở ứng dụng)*.
3. Những lần sau chỉ cần bấm **`Trang trại T&P`** ngoài Desktop, **`Mở Trang trại T&P`** trong thư mục, hoặc **`khoi_dong.bat`**. *(Nếu muốn tạo lại nút tắt bất kỳ lúc nào, bấm đúp **`tao_nut_tat_desktop.bat`**).*

## 2. Mở & thao tác trên điện thoại
- Bấm đúp **`chia_se_dien_thoai.bat`**, nhập **mã PIN bảo vệ** (khuyến nghị 4–6 số), sau đó mở địa chỉ `http://<IP-WiFi>:8686` hiển thị trên màn hình bằng trình duyệt điện thoại cùng mạng WiFi.
- Nếu muốn gửi link **4G/5G từ xa**, cài `cloudflared` và chạy thêm lệnh:
  ```cmd
  cloudflared tunnel --url http://127.0.0.1:8686
  ```
  *(Luôn đặt mã PIN khi mở link ra Internet!)*

## 3. Chỉnh sửa xong muốn gửi tiếp sang máy khác mà vẫn giữ nguyên dữ liệu
- Bấm đúp **`dong_goi_chuyen_may.bat`**.
- Script sẽ tự tắt server để chốt an toàn file `data/farm_management.db`, loại bỏ file rác (`__pycache__`, `.git`, `*.log`), rồi xuất file nén mới nhất vào thư mục **`exports\TrangTraiTP_Portable_YYYYMMDD_HHMM.zip`** để bạn gửi tiếp sang máy khác.

---

## 4. Xử lý nhanh lỗi thường gặp trên máy mới
- **Lỗi `ImportError: cannot import name 'BuildBackendWarning' from 'pip._vendor.pyproject_hooks'`:** Đây là lỗi `pip` trên máy đó bị hỏng. Bản `cai_dat_lan_dau.bat` mới (`v5.5.3`) sẽ **tự sửa chữa `pip`** bằng `ensurepip` / `get-pip.py`. Nếu vẫn lỗi, gỡ Python cũ trong *Settings → Apps* rồi cài lại Python 3.12 sạch từ https://www.python.org/downloads/ *(tick **Add Python to PATH**)*.
- **Thông báo Windows *"Ứng dụng này vừa bị chặn để bảo vệ bạn — python.exe"*:** Đây là chính sách bảo mật của Windows / quản trị viên máy tính chặn file `python.exe` chưa ký số (ảnh hưởng cả `pydoc` / tài liệu Python). Nếu là máy cơ quan, nhờ quản trị viên cho phép chạy Python hoặc cài Python từ Microsoft Store; sau đó chạy lại `cai_dat_lan_dau.bat`.
- **Tránh nhầm file:** Mở app hàng ngày bấm **`khoi_dong.bat`** hoặc nút xanh **`Mở Trang trại T&P`**. Chỉ bấm **`dong_goi_chuyen_may.bat`** khi muốn nén dữ liệu gửi sang máy khác.

---

## Cấu trúc thư mục chính
- `app.py`, `seed_data.py`: Backend FastAPI + SQLite + Snapshot + bảo mật mã PIN.
- `data/farm_management.db`: **Dữ liệu trang trại thực tế** (bắt buộc giữ lại khi sao lưu/chuyển máy).
- `snapshots/`: Các bản sao lưu dữ liệu JSON theo thời gian.
- `static/`: Giao diện Web Responsive (PC + Điện thoại), mô hình 3D Three.js, ảnh phác thảo/GPS & thư viện vendor.
- `cai_dat_lan_dau.bat`, `khoi_dong.bat`, `chia_se_dien_thoai.bat`, `dong_goi_chuyen_may.bat`: Bộ script tự động 1 chạm.
- `AGENTS.md`, `.cursorrules`, `CHANGELOG.md`: Quy tắc vận hành MCP và lịch sử phiên bản.

---

## 5. Hướng Dẫn Nhanh Tính Năng Mới (`v6.9` – `v6.28.0`)
- **💧 Đồng bộ hệ thống tưới trên server (`irrigation_plans`):** Toàn bộ phương án tưới (bơm, van, ống chính/nhánh/SUB-, béc) được lưu trực tiếp vào DB server (PC ↔ Web ↔ Điện thoại) và dùng đơn giá động từ `estimation_norms` (`18.000 ₫/m` ống chính, `3.500 ₫/m` ống nhánh PE, `8.500 ₫/cái` béc mặc định).
- **🔒 Khóa sổ kỳ / mùa vụ:** Bấm nhãn phiên bản góc dưới trái (`v6.28.0`) → nhập mã kỳ (VD `2027` hoặc `2027-12`) → **Khóa kỳ** để chặn thêm/sửa/xóa nhầm (`HTTP 423`). Chỉ `ADMIN` mở khóa được.
- **🗑️ Thùng rác (Xóa mềm):** Mọi thao tác xóa Chi phí, Thu hoạch, Nhật ký, Hàng cây đều hỏi xác nhận và chuyển vào **Thùng rác** (mục Phiên bản góc dưới trái) để khôi phục 1 chạm (`↺`). Chỉ `ADMIN` mới xóa vĩnh viễn.
- **⬇ Xuất Excel / CSV:** Bấm nút **`⬇ Excel/CSV`** / **`⬇ Thu hoạch`** / **`⬇ Lãi/Lỗ`** (chuẩn UTF-8 BOM mở thẳng bằng Microsoft Excel giữ nguyên dấu tiếng Việt).
- **🔄 Tự động sao lưu Turso Cloud về máy tính:** Bấm đúp **`cai_tu_dong_sao_luu.bat`** → chọn `1` để chạy ngầm khi mở Windows (kiểm tra mỗi `60s`, giữ `30` bản mới nhất tại `backups\`, tự sao lưu tức thì `6s` sau mỗi thay đổi trên PC).

## 6. Runbook Khôi Phục Sự Cố (1 Trang)
1. **Xóa nhầm 1 bản ghi:** Mở nhãn phiên bản góc dưới trái → **🗑️ Thùng rác** → bấm **`↺`** để khôi phục ngay.
2. **Sửa nhầm hàng loạt / muốn quay về mốc cũ:** Mở nhãn phiên bản → **Snapshots** → bấm **`↺ Khôi phục`** (hệ thống tự tạo bản `pre_restore_*` an toàn trước khi ghi đè).
3. **Mất kết nối Cloud / lỗi Render Free:**
   - Kiểm tra `https://trang-trai-tp.onrender.com/api/health` (đợi ~40s nếu Render vừa thức dậy).
   - Nếu cần chạy khẩn cấp ngoại tuyến trên PC: tạm đổi tên `.env` → `.env.off`, sao chép `backups\latest_turso_backup.db` đè vào `data\farm_management.db`, rồi chạy `khoi_dong.bat`.
4. **Cảnh báo tự động & Người phụ trách:** Khuyến nghị thêm monitor miễn phí **UptimeRobot** trỏ `https://trang-trai-tp.onrender.com/api/health` (nhận email ngay khi web gián đoạn).
5. **Quay lại phiên bản phần mềm cũ:** `git checkout v6.27.6-stable` (hoặc tag `*-stable` trước đó), sau đó push hoặc restart dịch vụ.
