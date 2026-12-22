# AGENTS.md — Quy Tắc Vận Hành, Kiểm Soát Lỗi MCP & Chống Tái Phạm

## 1. Quy Tắc Bắt Buộc (Core Operating Rules)
1. **MCP-First Debugging (Chạy MCP mọi lúc khi tìm và sửa lỗi):**
   - Trước khi viết tính năng mới, chẩn đoán nguyên nhân hoặc sửa bất kỳ lỗi nào (render 3D, console JS, state UI, API, lưu dữ liệu SQLite/Snapshot), **bắt buộc chạy công cụ MCP** (`kd_web_inspect_page`, `kd_web_call_api`, `kd_web_health` với `base_url="http://127.0.0.1:8686"` và Browser Inspector).
   - Tuyệt đối không đoán mò nguyên nhân khi chưa có log từ MCP/Console/Network.
2. **Đọc & Ghi Lịch Sử Lỗi (`AGENTS.md` & `.cursorrules`):**
   - **Trước mỗi lần chỉnh sửa code**, luôn đọc lại mục **Nhật Ký Lỗi Đã Khắc Phục** bên dưới để tránh lặp lại lỗi cũ.
   - **Sau mỗi lần sửa lỗi**, bắt buộc ghi bổ sung theo đúng định dạng:
     `[Ngày/Giờ] - [Tên Lỗi] - [Nguyên Nhân] - [Giải Pháp Đã Fix]`
   - Luôn đồng bộ quy tắc cốt lõi sang file `.cursorrules`.
3. **Quản Lý Phiên Bản & Sao Lưu (`Git` + `CHANGELOG.md` + `snapshots/`):**
   - Thực hiện `git commit` rõ ràng sau mỗi tính năng hoặc bản vá ổn định.
   - Mọi thao tác **Lưu phiên bản mới nhất (Backup)** phải xuất file JSON thực tế vào thư mục `snapshots/` (hỗ trợ mã kỳ `YYYY_MM` và thẻ phiên bản `vX.X_YYYY-MM-DD`) đồng thời cập nhật `CHANGELOG.md`.
4. **Quy Chuẩn Kỹ Thuật Dự Án:**
   - **Cổng Web Server:** Sử dụng cổng `8686` (`http://127.0.0.1:8686`) vì cả cổng `8000` và `8088` trên máy đều đang chạy dịch vụ khác (đã xác minh qua MCP `kd_web_health`).
   - **Import Map cho Three.js ES Modules:** Luôn khai báo `<script type="importmap">` ánh xạ `"three": "/static/vendor/three.module.min.js"` trước thẻ `<script type="module">` để `OrbitControls.js` phân giải đúng specifier `'three'`.
   - **Thư viện Frontend/3D:** Ưu tiên nạp local ES Modules / UMD từ `/static/vendor/` để tránh lỗi chậm mạng CDN, lỗi CORS hoặc lệch phiên bản Three.js addon.
   - **Three.js Memory & Raycasting:** Khi cập nhật mô hình 3D theo trạng thái lô đất, chỉ cập nhật `material.color` / `emissive` hoặc `dispose()` geometry/material cũ trước khi dựng lại để tránh rò rỉ bộ nhớ WebGL.

---

## 2. Nhật Ký Lỗi Đã Khắc Phục (Anti-Regression Error Log)

- `[2026-12-22 11:26] - [Xung Đột Cổng Web 8000 & 8088] - [Kiểm tra bằng MCP kd_web_health phát hiện cả cổng 127.0.0.1:8000 và 127.0.0.1:8088 đều đang chạy ứng dụng khác trên máy] - [Cấu hình toàn bộ FastAPI Server, kịch bản khởi động và tham số base_url kiểm thử MCP sang cổng trống đã xác minh http://127.0.0.1:8686]`
- `[2026-12-22 11:36] - [Lỗi Console 404 Not Found tại /favicon.ico] - [Chạy MCP kd_web_inspect_page kết hợp kiểm tra Uvicorn log phát hiện trình duyệt tự gọi GET /favicon.ico trả về 404 làm xuất hiện cảnh báo trong console_errors] - [Bổ sung thẻ link rel="icon" SVG inline trong static/index.html và thêm route GET /favicon.ico trả về SVG 200 OK trong app.py]`
- `[2026-12-22 11:44] - [Thu Hẹp Flexbox Viewport < 1100px & Mất Ngữ Cảnh WebGL Khi Reload Trên Headless GPU] - [Kiểm thử bằng Browser Inspector phát hiện vùng .main-area/.content-viewport thiếu width tường minh khiến khung 3D co nhỏ tạm thời lúc khởi tạo, kết hợp ShadowMap 2048x2048 làm đầy VRAM phần mềm gây lỗi WebGL context loss và khóa mở Drawer chi tiết lô] - [Cố định width cho .main-area/.stage-3d-wrapper, thêm ResizeObserver chặn cấp phát framebuffer < 120px, tối ưu VRAM WebGL, tách dữ liệu plotsDataMap độc lập với WebGL để Drawer luôn mở 100%, và tích hợp cơ chế tự động chuyển sang 2.5D Interactive Canvas khi trình duyệt khóa WebGL]`
- `[2026-12-22 11:44] - [Che Khuất Nút Lô XC-02 Bởi Thanh Floating Quick Bar Ở Độ Phân Giải 1440x900] - [Kiểm thử trực quan phát hiện chiều cao .stage-3d-wrapper (calc(100vh - 235px)) kéo xuống sát đáy màn hình làm thanh #floating-quick-bar đè lên một phần nút chọn lô thứ 5] - [Điều chỉnh chiều cao .stage-3d-wrapper thành calc(100vh - 276px) để tạo khoảng hở an toàn phía trên thanh nút tắt cố định]`
- `[2026-12-22 13:16] - [Thiếu Nút Tắt Khởi Động Nhanh Trên Màn Hình Desktop Windows & Tràn Ngang Thanh Quick Bar Ở DPI 125%] - [Kiểm tra màn hình Desktop (C:\Users\ADMIN\Desktop) phát hiện chưa xuất biểu tượng Shortcut (.lnk) ra ngoài Desktop để bấm mở nhanh như các ứng dụng khác trên máy; đồng thời thanh #floating-quick-bar thiếu flex-wrap/max-width dễ bị khuất trên màn hình tỷ lệ phóng 125%-150%] - [Tạo icon riêng farm_icon.ico, kịch bản launch_app.ps1 tự bật ngầm FastAPI cổng 8686 & mở trình duyệt, xuất shortcut "Quản Lý Vườn Cà Phê 3D.lnk" trực tiếp ra màn hình Desktop, và nâng cấp #floating-quick-bar có nhãn "⚡ CHỌN NHANH:" nổi bật kèm flex-wrap chống tràn mọi độ phân giải]`
- `[2026-12-22 13:23] - [Thu Hẹp & Che Khuất Mô Hình 3D Do position:fixed + transform:translateX(-50%) Trên #floating-quick-bar & Cắt Tiêu Đề Topbar Ở 1024x768] - [Kiểm thử bằng Browser Inspector phát hiện dùng position:fixed kết hợp left + transform:translateX(-50%) làm CSS thu hẹp độ rộng thanh nút tắt còn 50% khiến thanh #floating-quick-bar bị gập thành 3-5 dòng đè lên mô hình 3D và các nút chọn lô; đồng thời .topbar khóa cứng height:68px làm cắt nhẹ tiêu đề h1 ở màn hình 1024x768] - [Chuyển #floating-quick-bar thành thanh Docked Flex toàn chiều rộng cố định ngay dưới .content-viewport (1 dòng gọn ở 1440x900, 2 dòng gọn ở 1024x768, 0% che khuất 3D & nút lô) và đổi .topbar sang min-height:68px; height:auto; flex-wrap:wrap]`
- `[2026-12-22 14:09] - [Trùng Nhãn Ao 1/Ao 2, Ngập Nhãn 27 Mốc GPS & Xuống Dòng Badge Sidebar Trên Bản Đồ Đồi Dốc v2.0] - [Kiểm thử bằng MCP kd_web_inspect_page & Browser Inspector sau khi nâng cấp địa hình đồi dốc phát hiện nhãn Ao 1 và Ao 2 chồng lên nhau, 27 mốc GPS bật mặc định che khuất tên 3 khu cà, badge "1 sắp hết" xuống 3 dòng, và góc camera TOP hơi sát làm đỉnh Bắc chạm thanh HUD] - [Đặt mặc định showGpsMarkers=false (vẫn bật/tắt 1 chạm), tách tọa độ neo nhãn Ao 1/Ao 2, mở rộng khoảng cách camera cho DEFAULT/SLOPE/TOP, thêm white-space:nowrap cho .nav-badge và min-height:0 cho .drawer-body để hiển thị đủ 4 nút thao tác]`
