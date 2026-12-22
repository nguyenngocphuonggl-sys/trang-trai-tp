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
