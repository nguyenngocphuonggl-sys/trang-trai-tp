# CHANGELOG — Hệ Thống Quản Lý Trang Trại Thông Minh 3D

Tài liệu lưu trữ lịch sử phát hành phiên bản phần mềm và danh sách các bản sao lưu dữ liệu trang trại (**Snapshots**).

---

## [v1.0.3] - 2026-12-22 (`2026_12`)
### Khắc phục triệt để bố cục Thanh **`⚡ CHỌN NHANH`** & Responsive `1024×768` – `1440×900`
- Chuyển `#floating-quick-bar` từ dạng nổi (`position: fixed`) sang thanh **Docked Flex toàn chiều rộng** cố định ở đáy màn hình: hiển thị **1 dòng duy nhất** ở `1440×900` và **2 dòng gọn gàng** ở `1024×768`, **0% che khuất** mô hình 3D hay 5 nút chọn lô (`CF-01`..`XC-02`).
- Cho phép `.topbar` tự giãn chiều cao & xuống dòng linh hoạt (`min-height: 68px; height: auto; flex-wrap: wrap`), loại bỏ hoàn toàn tình trạng cắt tiêu đề ở màn hình nhỏ/DPI cao.

---

## [v1.0.2] - 2026-12-22 (`2026_12`)
### Bổ sung Nút Tắt Màn Hình Desktop (`.lnk`) & Tối ưu Thanh Chọn Nhanh Đa Độ Phân Giải
- Tạo biểu tượng ứng dụng `farm_icon.ico`, kịch bản khởi chạy thông minh `launch_app.ps1` (tự động kiểm tra và bật ngầm FastAPI cổng `8686` nếu chưa chạy rồi mở ngay trình duyệt) và xuất nút tắt **`Quản Lý Vườn Cà Phê 3D.lnk`** trực tiếp ra màn hình **Windows Desktop**.
- Nâng cấp thanh **`⚡ CHỌN NHANH`** cố định trên giao diện Web (`#floating-quick-bar`) với viền sáng Emerald, `z-index: 65` và `flex-wrap` chống khuất nút ở mọi tỷ lệ phóng màn hình Windows (`100%` – `150%`).

---

## [v1.0.0] - 2026-12-22 (`2026_12`)
### Khởi tạo hệ thống & Mô hình 3D Bản sao số (Digital Twin)
- **Phân tích địa hình thực tế:** Dựng mô hình 3D trang trại tỷ lệ thực theo 27 mốc đo đạc GPS (`Lat: 12.439884, Lng: 107.830175`, tổng diện tích `3,12 ha`, chu vi `706,1 m`, tái hiện chính xác góc khuyết chữ V phía Nam `Mốc 2 - 1 - 27`, hồ chứa nước trung tâm, nhà kho & sân phơi, đường giao thông bao quanh và đường nội bộ).
- **Quản lý 5 phân khu canh tác:**
  - `LOT-CF-01`: Lô Cà Phê Tây Nam (`0,82 ha` - Robusta TR4)
  - `LOT-CF-02`: Lô Cà Phê Tây Bắc (`0,74 ha` - Robusta Thiện Trường)
  - `LOT-XC-01`: Khu Xen Canh Bắc - Đông Bắc (`0,58 ha` - Cà phê + Sầu riêng Ri6)
  - `LOT-HT-01`: Lô Hồ Tiêu Đông Trung Tâm (`0,46 ha` - Hồ tiêu Vĩnh Linh)
  - `LOT-XC-02`: Khu Xen Canh Đông Nam (`0,41 ha` - Cà phê + Hồ tiêu trụ sống)
- **Nghiệp vụ cốt lõi:** Quản lý lô đất & lịch sử cải tạo đất, Nhật ký canh tác tự động trừ kho vật tư & tính chi phí theo lô, Quản lý thu hoạch & biểu đồ lợi nhuận, Báo cáo cảnh báo sâu bệnh đồng bộ màu sắc 3D, Cụm nút tắt thao tác nhanh (Floating Quick Bar) và Hệ thống Sao lưu/Khôi phục Snapshot (`vX.X_YYYY-MM-DD` / `YYYY_MM`).

---

## Lịch Sử Bản Sao Lưu Dữ Liệu (Farm Data Snapshots)
<!-- SNAPSHOT_HISTORY_START -->
- `v1.1_2026-12-22_114210` (`Kỳ 2026_12` | `2026-12-22 11:42:10`) — Sao lưu trạng thái canh tác, kho vật tư & sản lượng mới nhất
- `v1.0_2026-12-22` (`Kỳ 2026_12`) — Khởi tạo dữ liệu nền trang trại vụ mùa 2026-2027.
<!-- SNAPSHOT_HISTORY_END -->
