# Trang trại T&P — Hệ Thống Quản Lý Trang Trại Thông Minh 5D (v6.10.0)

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
