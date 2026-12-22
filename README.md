# Hệ Thống Quản Lý Trang Trại Thông Minh 3D (AgriTech Digital Twin)

Ứng dụng web quản lý trang trại cây công nghiệp lâu năm (**Cà phê, Hồ tiêu, Cây ăn trái xen canh**) tích hợp bản sao số 3D (**Three.js**) dựng sát theo bản đồ đo đạc GPS 27 mốc ranh giới (`Lat: 12.439884, Lng: 107.830175`, diện tích `3,12 ha`, chu vi `706,1 m`).

## Khởi chạy nhanh
Chạy trực tiếp file `start_server.bat` hoặc mở PowerShell tại thư mục dự án:
```powershell
python app.py
```
Sau đó mở trình duyệt tại: **http://127.0.0.1:8686**

## Cấu trúc dự án
- `app.py`: Backend FastAPI + SQLite (`data/farm_management.db`) + Hệ thống Sao lưu/Khôi phục Snapshot (`snapshots/`) & đồng bộ `CHANGELOG.md`.
- `seed_data.py`: Tọa độ thực 27 mốc ranh giới GPS, phân khu 5 lô canh tác, hạ tầng hồ chứa nước, nhà kho và dữ liệu mẫu đa mùa vụ.
- `static/`: Giao diện AgriTech Dashboard, Mô hình 3D Three.js (`static/js/farm3d.js`), Biểu đồ lợi nhuận & Cụm nút tắt thao tác nhanh (`static/js/app.js`).
- `AGENTS.md` & `.cursorrules`: Quy tắc vận hành MCP-first và nhật ký chống tái phạm lỗi.
- `CHANGELOG.md`: Lịch sử phiên bản và nhật ký các bản Snapshot dữ liệu trang trại.
