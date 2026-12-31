# CHANGELOG — Hệ Thống Quản Lý Trang Trại Thông Minh 3D

Tài liệu lưu trữ lịch sử phát hành phiên bản phần mềm và danh sách các bản sao lưu dữ liệu trang trại (**Snapshots**).

---

## [v6.29.1] - 2026-12-31 (`2027_01`)
### Chỉ Hiện 2 Đầu Kéo & Điểm Uốn Khi Chọn Đúng 1 Đường Ống (3D & 2.5D)
- **Giảm rối bản đồ & tránh nhầm cảnh báo sâu bệnh ([demo_overlay.js](static/js/demo_overlay.js)):**
  - WebGL 3D & 2.5D Fallback: Chỉ vẽ chấm xanh lá (đầu ống), chấm cam (cuối ống) và chấm điểm uốn (`#f472b6`) khi **`isSel === true`** (người dùng đã bấm chọn đúng 1 đường ống trong chế độ **Di chuyển / Sửa**); không còn bật đồng loạt trên toàn bộ mạng ống.
  - 2.5D hit-test `PIPE_NODE` cũng chỉ bắt điểm kéo của đúng ống đang chọn (bấm lần 1 vào ống sẽ chọn ống và hiện 2 đầu kéo).
  - Thêm dòng chú thích ngắn trong panel **1. Công cụ đặt / vẽ** (`#irr-handle-legend`): **`Xanh lá: đầu ống • Cam: cuối ống (bấm chọn 1 ống để kéo)`**.
  - Giữ nguyên 100% tính năng kéo 2 đầu, thêm/xóa điểm uốn và nút **`↩ Quay lại`**.
- Tăng phiên bản **`v6.29.1`** (`X-TP-Fresh != 6.29.1`, cache-bust `?v=6.29.1`).

---

## [v6.29.0] - 2026-12-31 (`2027_01`)
### Giữ Cả 2 Cây Ổi (Đổi Tên Phân Biệt), Cảnh Báo Khoảng Cách `3,0 m` Khi Ghim/Dời Cây & Gió Thổi Lệch Pha Vườn Rau (`crownPivot`)
- **Giữ nguyên 2 cây ổi `CT-*` trên Turso (không xóa cây nào, [app.py](app.py)):**
  - Migration idempotent `guava_distinct_labels_v6290` tự đổi tên phân biệt rõ (chỉ khi tên còn là `'Cây ổi'`, không ghi đè nếu chủ vườn tự đổi sau này):
    - `CT-202612291657228508` (`(31.32, -20.07)`) → **`Cây ổi (Ao 2)`**
    - `CT-202612291659040829` (`(1.07, 23.8)`) → **`Cây ổi (Nhà kho)`** *(cách nhau `53,3 m`)*
- **Cảnh báo khoảng cách khi ghim/dời cây ([app.py](app.py), [app.js](static/js/app.js), [index.html](static/index.html)):**
  - Hằng số dễ chỉnh **`TREE_PROXIMITY_THRESHOLD_M = 3.0`** (kiểm tra toàn bộ `custom_trees` ở cả backend & frontend) và **`ROW_TREE_PROXIMITY_THRESHOLD_M = 1.2`** (cảnh báo khi đè sát thân cà phê/trụ tiêu trên frontend, tránh báo nhầm giữa hàng `3 m × 3 m`).
  - `POST /api/custom-trees` và `PUT /api/custom-trees/{id}` (khi di chuyển `> 0,05 m`, bỏ qua chính nó) trả `HTTP 409 PROXIMITY_WARNING` nếu chưa gửi `confirm_overlap: true`; vẫn giữ nguyên RBAC (`VIEWER` / `X-TP-AI-Mode: read-only` bị chặn `403`).
  - Hộp thoại `#modal-proximity-confirm` (dùng chung cho WebGL 3D & 2.5D Fallback, cả Desktop & Mobile): nêu tên cây gần nhất, khoảng cách thực tế, ngưỡng **`3,0 m`**, câu cảnh báo rõ ràng, **`Tiếp tục`** (lưu/dời) và **`Hủy`** (không lưu, giữ nguyên vị trí cũ).
- **Hiệu ứng gió thổi lung lay vườn rau `vegetable_bed` ([farm3d.js](static/js/farm3d.js)):**
  - WebGL 3D: Tách riêng gốc/thân `stem` bám cố định trên luống đất và bọc toàn bộ lá ngoài + lá non + nõn trong **`crownPivot` (`y = 0.08`)**; mỗi bụi trong `4 × 10 = 40` bụi rau có `phase`, `speed`, `amp` riêng kết hợp sóng gió đợt (`gust`) theo tọa độ `(wx, wz)`. `0` cấp phát geometry/material mỗi khung hình.
  - 2.5D Fallback: Giữ chấm gốc rau cố định tại `(p.x, p.y)`, chỉ lay nhẹ lá/nõn theo cùng hàm sóng gió nhẹ.
- **Kiểm thử:** `15/15` unit tests (`test_15_guava_distinct_labels_and_proximity_warning` PASS), QA trực quan `1440×900` & `390×844` trên `8787` (`0` lỗi console/page), `self_audit.py` đạt `100.0/100`.

---

## [v6.28.0] - 2026-12-31 (`2027_01`)
### Khắc Phục Toàn Bộ Phát Hiện Kiểm Toán: Đồng Bộ Turso Gốc, Đưa Hệ Thống Tưới Vào DB Server, Đơn Giá Động, Bảo Mật RBAC `/api/docs`, Khôi Phục Đủ 15 Bảng & Tối Ưu Responsive
- **Mức Nghiêm trọng:**
  - **Đồng bộ nguồn dữ liệu gốc (Single Source of Truth):** Đã sao lưu bản cũ `backups/farm_management_before_v6280_20261231_134428.db` (`610.304 B`) và đồng bộ `backups/latest_turso_backup.db` → `data/farm_management.db` (`675.840 B`). Giữ nguyên 2 cây ổi `CT-*` (`(31.32, -20.07)` và `(1.07, 23.8)`) chờ chủ vườn xác nhận tọa độ; không còn `SP-*` seed trùng.
  - **Đồng bộ hệ thống tưới qua DB server ([app.py](app.py), [demo_overlay.js](static/js/demo_overlay.js)):** Bổ sung bảng `irrigation_plans` (`id, name, data_json, is_active, updated_at, deleted_at`) + API `GET/POST/PUT/DELETE` và `PUT /api/irrigation-plans/sync` (chuyển an toàn `merge` từ `localStorage` lên server, chống ghi đè bằng `expected_updated_at` → `409 Conflict`). Chuẩn hóa `pts` trong `loadPlans()`, `_apiPlanToLocal()`, `safeClonePlan()`, `computeStats()` và vẽ 3D để không lỗi khi nạp dữ liệu cũ/bên ngoài; bỏ `POST` thừa khi chỉ mở panel tưới.
  - **Đơn giá tưới động từ CSDL ([demo_overlay.js](static/js/demo_overlay.js)):** Gỡ bỏ hoàn toàn bảng giá gán cứng `22.000 / 12.000`; đọc trực tiếp từ `estimation_norms` (khởi tạo mặc định **`18.000 ₫/m` ống chính, `3.500 ₫/m` ống nhánh PE, `8.500 ₫/cái` béc**).
  - **Backup / Restore / Diễn tập khôi phục phủ đủ 15 bảng ([app.py](app.py), [backup_and_restore_drill.py](scripts/backup_and_restore_drill.py)):** Bổ sung `irrigation_plans`, `closed_periods`, `pepper_pole_positions`, `tree_overrides`, `material_purchases`, `material_issues`, `asset_events` và bảo toàn `deleted_at`. Sửa lỗi sắp xếp tên snapshot (`v6.7 > v6.28`) sang sắp xếp theo `mtime`.
- **Mức Cao:**
  - **Phân quyền `/api/docs` & khóa FastAPI docs ([app.py](app.py), [app.js](static/js/app.js)):** Giới hạn `/api/docs` chỉ cho `ADMIN` (`403` + ghi `audit_log` cho `EDITOR`/`VIEWER`/AI-RO); đồng bộ `include_docs` trong `/api/bootstrap`; tắt mặc định `/docs`, `/redoc`, `/openapi.json` (`TP_ENABLE_FASTAPI_DOCS=0`).
  - **SQLite `WAL` + `busy_timeout=5000`**, sửa `api_export_csv` truyền thiếu `request` (`TypeError`), chống gửi trùng lặp `4s` (`deduplicated: True`) trên `POST /api/expenses` & `POST /api/harvests`, bổ sung `withSubmitLock`, cảnh báo `offline`/`online`/`unhandledrejection`.
- **Mức Trung bình:**
  - Bổ sung API liệt kê & xác minh bản sao lưu mã hóa (`.tpbak.enc`) cho `ADMIN` (`GET /api/snapshots/encrypted`, `POST /api/snapshots/encrypted/{fn}/verify`), xoay vòng `audit_log` giữ `5.000` dòng mới nhất, khóa phiên bản `requirements.txt`, siết chặt `scripts/self_audit.py` (kiểm tra ZIP, đủ bảng backup/restore/drill, `WAL`, đồng bộ phiên bản; sửa cảnh báo giả trên `security.json.example`).
  - Sửa Responsive: Laptop `1024×768` thu gọn `.stage-3d-wrapper` (`min-height: 460px`) để thấy đủ `#hud-compass` & `#hud-crop-legend`; Mobile `390×844` xếp `.topbar` gọn 3 dòng (`Tháng:` `right = 373px <= 390px`), đẩy `#ov-hud-top-right` xuống dưới `.hud-toolbar` (`top: 72px`), `#ov-hike-telemetry` không bị minimap che, `#btn-mobile-menu` đạt `44×44px`; sửa theme sáng không bị kẹt nền tối khi xoay vòng nút `☀️ Sáng / 🌙 Tối`.
- **Mức Thấp:**
  - Đồng bộ `v6.28.0` trên `app.py`, `static/index.html`, `static/js/app.js`, `static/js/demo_overlay.js`, `launch_app.ps1`, `README.md`, `HUONG_DAN_DEPLOY_FREE.md`, `CHANGELOG.md`.
  - Cập nhật `dong_goi_chuyen_may.bat` kéo bản `latest_turso_backup.db` mới nhất khi có `.env`.
  - Tạo snapshot `v6.28.0_2026-12-31_140606.json` (`15/15` bảng drill PASS) và đóng gói 1 file ZIP sạch duy nhất `exports/TrangTraiTP_Portable_v6280_20261231_1406.zip`.

---

## [v6.27.6] - 2026-12-31 (`2027_01`)
### Dựng Thẳng Bụi Rau Xanh, Viền Gỗ Luống Rau/Hoa Liền Khít & Triệt Tiêu Mảng Xanh Đâm Thủng Đất Cạnh Nhà Kho / Cây Ổi
- **Cây rau dựng thẳng đứng tươi tự nhiên ([farm3d.js](static/js/farm3d.js)):**
  - Nguyên nhân cũ: lá rau (`blade`) dạng dẹt bị nghiêng bẹp `24°` + `swayingGarden3D` lắc toàn bộ cụm `amp: 0.13` (~`10°`) làm cả luống trông như bị đổ nghiêng.
  - Đã tạo hình lại **4 hàng × 10 bụi cải xanh** đứng thẳng trên thân gốc (`stem`), **6 lá ngoài cúp mở hướng lên (`33°`)** bằng pivot chuẩn Y→X (`pv.rotation.y`, `blade.rotation.x = 0.58`), **4 lá non bên trong dựng đứng hơn (`0.28`)** ôm nõn vàng chanh, và hạ gió lắc nhẹ tự nhiên (`amp: 0.038` rau, `0.068` hoa).
- **Khung viền gỗ liền mạch bám dốc cho `Vườn rau` & `Vườn hoa` ([farm3d.js](static/js/farm3d.js)):**
  - Thêm hàm `buildSlopedRectCurbGeometry()` thay thế các thanh `BoxGeometry` rời bị ngược dấu `rotation.z` gây khuyết bậc thang ở mép trái luống rau.
- **Triệt tiêu mảng lục giác xanh đậm đâm thủng nền đất giữa `Nhà kho` & `Cây ổi` ([farm3d.js](static/js/farm3d.js)):**
  - Nguyên nhân: `terrainMesh` thô (`56×56`, ô `6.78 m`, `-0.15 m`) tạo gờ lồi tại vòng san nền `warehouse` (`d = 9..16.5 m`) trồi cao `+0.35 m` xuyên thủng nền `LOT-CF-NHO (+0.28)` và vòng chân trụ tiêu (`+0.44`).
  - Nâng độ mịn lưới đồi `segs: 56 → 112` (ô `3.39 m`), hạ offset `terrainMesh` từ `-0.15 → -0.36 m` và làm mượt biên san `warehouse` (`6.5..16.0 m`) → **0 điểm đâm thủng** trên toàn bộ vùng `[-25..15] × [8..50]`.
- Tăng phiên bản **`v6.27.6`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.27.6`, cache-bust `?v=6.27.6`).

---

## [v6.27.5] - 2026-12-31 (`2027_01`)
### Đàn Chó Bám Đất Mềm Mại, Nền/Góc Hiên Nhà Phẳng Vững, Xóa Sạch Bền Vững & Tự Nối Nhánh 3 `SUB-` Tiết Kiệm `116 m` Ống
- **Sửa lỗi đàn chó chui xuống đất & bo tròn tự nhiên ([farm3d.js](static/js/farm3d.js), [streetview_2d.js](static/js/streetview_2d.js)):**
  - Chuyển `this.yardDogs3D` ra trực tiếp `this.farmRoot` theo **tọa độ thế giới** (giới hạn gọn trong dải cỏ xanh phía Tây sân `x ∈ [-20.1, -18.0]`, `z ∈ [42.2, 58.2]`) và cập nhật `y = getTerrainHeight(nx, nz) + 0.44 + hop` mỗi khung hình (trên mặt cỏ `+0.42`) — không còn con nào chui xuống đất ở cả 3D, 2.5D và 5D.
  - Tạo hình lại 4 chú chó ta bằng các khối bo tròn mềm mại (thân/vai/hông, cổ + vòng cổ + chuông vàng, đầu tròn, mõm thon, mũi đen, 2 mắt, tai cụp, đuôi cong vẫy, 4 chân thon có bàn chân).
- **Cố định phẳng nền nhà, hiên hồng đào & cột góc Tây-Bắc phía vườn rau ([farm3d.js](static/js/farm3d.js)):**
  - Lấy cao độ cao nhất trên 6 điểm biên nhà + hiên (`hMaxCorner`) và đặt `hg.position.y = Math.max(gy + 0.48, hMaxCorner + 0.34)` → **không còn cỏ cắt chéo qua hiên gạch hồng**.
  - Bệ móng đá ấm kéo sâu `-6.8 m`, thêm **len viền sáng (`porchTrim`)**, **2 bậc tam cấp phía Tây**, **đế cột đá (`cornerPlinth`)** và tăng độ dày `cornerPillar` (`0.50×3.65×0.50`), `lintelFront`/`lintelSide`/`recessCeil` giúp góc nhà gần vườn rau liền khối vững chắc.
- **Sửa bền vững nút `🗑️ Xóa sạch toàn bộ đã ghim` ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Bổ sung `safeClonePlan()`, `persistPlans()` (tự xử lý `QuotaExceededError`), giải phóng bộ nhớ `geometry/material.dispose()` cho `ov.irrGroup3D`, và đồng bộ `ov.plan` + `ov.plans` + `draftPipe` + `selected` + `#irr-pinned-list` + chỉ số cả khi người dùng bấm lại lúc danh sách đang trống.
- **Tự nối nhánh 3 `SUB-` cho mọi đoạn hàng rời, tiết kiệm `116 m` ống ở `CF-NHO` ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Gỡ điều kiện `|| segs.length === 1` khỏi `attachToMain` (`distFromHead <= 14`) để **không còn kéo ống rỗng 83,6 m bên Tây nhà/kho (`Col 1`) hay 42,8 m bên Đông Bắc (`Col 21`)**.
  - Tự gom mọi đoạn rời nối qua **2 nhánh 3 `SUB-` (`Ø20`, xanh ngọc)**: **`32 m`** (nối `Col 1..6` Nam sân vào `Col 7`) và **`5 m`** (nối `Col 21` Đông vào `Col 20`), giảm ống nhánh `CF-NHO` từ **`2.082 m → 1.966 m` (`-116 m`)**, ống chính từ **`234 m → 228 m`**, chi phí dự kiến **`20.218.551 ₫ → 19.667.167 ₫`**.
  - Nâng nhẹ cao độ hiển thị ống (`MAIN: 2.10`, `BRANCH: 1.62`) + đầu bịt xanh nhỏ tại mũi ống nhánh ven đường nhựa, và tự trả bán kính mặc định `5.0 m` khi chuyển về khu cà phê.
- Tăng phiên bản **`v6.27.5`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.27.5`, cache-bust `?v=6.27.5`).

---

## [v6.27.4] - 2026-12-31 (`2027_01`)
### Ống Chính Luôn Vàng Đậm, Tắt Vòng Tròn Đỏ Dưới Gốc Cây, Nhánh 3 `SUB-` Tránh Hiên/Kho, Hoàn Thiện Góc Nhà & Thêm Đàn Chó Ta Đi Lại
- **Ống chính luôn màu vàng đậm ([demo_overlay.js](static/js/demo_overlay.js)):**
  - `MAIN` pipe dùng **`0xd97706` / `#d97706`** (chưa chọn) và **`0xf59e0b` / `#b45309`** dày hơn `1.2×` (khi chọn) — **không còn đổi sang màu đỏ cam**.
- **Tắt vòng tròn đỏ/cam dưới gốc cây mặc định ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Đặt `ov.showDry = false` và bỏ tick `#irr-chk-dry` (`Cây chưa tưới`) mặc định (vẫn bật lại khi cần rà soát).
- **Mở rộng tách hàng & tạo nhánh 3 `SUB-` tránh chạy ống qua `Nhà kho / Chuồng gà / Vườn rau / Hiên` ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Mở rộng vùng chắn `splitRowSegmentsAroundYard()` (`±4.2 m` Tây, `+8.5 m` Bắc bao trọn cả `Nhà kho`) và tách cả khoảng trống `> 18 m` để các hàng `H1–H6` quanh sân nhà tự tách đoạn **(Bắc)/(Nam)** và nối ngắn qua **1 nhánh 3 `SUB-` (`Ø20`, `27 m`)** tách trực tiếp từ nhánh phụ liền kề (`H7`).
- **Hoàn thiện góc hiên thụt `Nhà ở` gần vườn rau ([farm3d.js](static/js/farm3d.js)):**
  - Bổ sung **cột góc trắng đặc (`cornerPillar`)**, **dầm ngang mặt trước & mặt bên (`lintelFront`, `lintelSide`)**, **tấm trần hiên thụt (`recessCeil`)**, và **tường trong (`innerEntryWall`)** — xóa hoàn toàn cảm giác góc nhà bị khuyết lỗ.
- **Thêm đàn chó ta 4 con đi lại & vẫy đuôi trước hiên nhà ([farm3d.js](static/js/farm3d.js), [streetview_2d.js](static/js/streetview_2d.js)):**
  - Bổ sung **4 chú chó ta** (Vàng, Đen/Mực, Trắng đốm, Nâu con có vòng cổ màu riêng) đi lại nhịp nhàng, bước chân và vẫy đuôi đồng bộ trên cả **3D WebGL (`this.yardDogs3D`)**, **2.5D Fallback** và **5D Street View**.
- Tăng phiên bản **`v6.27.4`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.27.4`, cache-bust `?v=6.27.4`).

---

## [v6.27.3] - 2026-12-31 (`2027_01`)
### Ống Chính Vàng Đậm, Đồng Mức Nâu Nhạt, Bỏ Vòng Gốc Cây Ghim, Sửa Ao 1 Xám, Chống Cắt Góc Nhà/Rau & Nhánh 3 Tiết Kiệm Ống
- **Ống chính vàng đậm tươi & đường đồng mức nâu nhạt ([farm3d.js](static/js/farm3d.js), [demo_overlay.js](static/js/demo_overlay.js)):**
  - `MAIN` pipe → **vàng đậm tươi (`0xf59e0b` / `#f59e0b`)**, đang chọn → **đỏ cam (`0xef4444` / `#dc2626`)**, nhánh 3 `SUB` → **xanh ngọc (`0x06b6d4`)**, nhánh phụ `BRANCH` → **xanh lam (`0x0ea5e9`)**.
  - Đường đồng mức (3D & 2.5D) → **nâu nhạt dịu (`0xb08968` / `rgba(176,137,104,0.55)`)**.
- **Bỏ các vòng tròn dưới gốc cây mới ghim ([farm3d.js](static/js/farm3d.js)):**
  - Gỡ bỏ `pinRing` vàng và `poleRing` tím trên các cây trong `buildSpecialTrees3D()` (`Cây ổi`, `Cây cam`, `Trụ tiêu` mới ghim...) — chỉ giữ vòng đỏ khi cây chết.
- **Sửa lỗi `Ao 1` bị biến thành màu xám ([farm3d.js](static/js/farm3d.js)):**
  - Nguyên nhân: `innerRim` (`0x334155`, đỉnh `1.135 m`) cao bằng đáy dao động mặt nước (`1.13 m`) nên trồi lên che kín `Ao 1`.
  - Đã hạ `bank.position.y = -1.05` & `innerRim.position.y = 0.62` (đỉnh `0.76 m`), nâng `water.position.y = 1.24` (`renderOrder = 3`, `polygonOffset: true`) và vòng gợn `y = 1.30` (`renderOrder = 4`) → cả `Ao 1` và `Ao 2` luôn **xanh biển tươi kèm sóng & gợn đồng tâm chuyển động**.
- **Chống mất góc & lơ lửng tại `Nhà ở`, `luống rau`, `luống hoa` ([farm3d.js](static/js/farm3d.js)):**
  - Nâng `lawn` (`infra.yard`) từ `+0.14 → +0.42` (cao hơn mặt lô `LOT-CF-NHO +0.28`), nâng nền vườn rau/hoa `+0.48`, rãnh đất vồng `+0.56`, cây `+0.56`, chia mỗi cạnh thanh gỗ viền thành **4 đoạn nghiêng bám sát độ dốc đồi**, và đặt sàn nhà khớp `gy + 0.38` cùng bệ móng sâu.
- **Nhánh 3 (`SUB-`) tiết kiệm ống, không chạy đoạn trống không có cây ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Áp dụng cho cả `Tiêu` và `Cà phê`: các đoạn nhánh phía Nam sân nhà (`H2..H5 (Nam)`) không kéo ngược đoạn trống qua nhà, mà nối qua **1 nhánh 3 ngắn (`SUB-`, `Ø20`, `22 m`)** tách thẳng từ nhánh phụ liền kề phía Đông khu nhà (`H6`).
- Tăng phiên bản **`v6.27.3`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.27.3`, cache-bust `?v=6.27.3`).

---

## [v6.27.2] - 2026-12-31 (`2027_01`)
### Đồng Nhất Trụ Tiêu Ghim Thêm, Ống Chính Bám Dốc Nổi Bật, Ao Nước Gợn Sóng Động & Bám Đất Móng Nhà / Vườn Rau
- **Đồng nhất trụ tiêu ghim thêm (`SPECIAL_TREES`) với trụ tiêu theo hàng ([farm3d.js](static/js/farm3d.js)):**
  - Thay khối trụ xanh + chùm quả đỏ nổi cũ trong `buildSpecialTrees3D()` bằng đúng mẫu **trụ gỗ màu mật ong mảnh (`0xd4a373`, `3.7 m`) + đầu bo tròn + dây xoắn nâu + 3 cụm lá xanh tươi + gié đỏ/vàng rủ + vòng chân tím (`0xa855f7`)**, bỏ vòng vẽ quả tròn chung cho `tType === 'PEPPER'`.
- **Khắc phục mất đoạn ống chính & trùng màu đường đồng mức ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Bổ sung `samplePipePoints()` lấy mẫu cao độ địa hình dày **`4 m`** dọc mỗi đoạn ống với độ cao nổi **`MAIN: 1.95 m`**, **`BRANCH: 1.48 m`** → ống bám khít sườn đồi, **không còn chìm xuống đất**.
  - Tăng kích thước & tách màu hoàn toàn khỏi đường đồng mức vàng: **`MAIN` xanh dương hoàng gia (`0x1d4ed8`, `0.30–0.38 m` / `4 px`)**, **`BRANCH` xanh lam (`0x0ea5e9`, `0.13–0.17 m` / `2 px`)**, **ống đang chọn & bản nháp cam rực (`0xea580c` / `0xf97316`)**.
- **Nâng cấp mặt ao nước sinh động có gợn sóng ([farm3d.js](static/js/farm3d.js)):**
  - **3D WebGL:** Thêm `createWaterTexture()` (texture gradient xanh lam-ngọc + vệt lấp lánh + sóng gợn), viền đá ướt sẫm màu trong lòng ao, **UV scroll liên tục** và **3 vòng gợn sóng đồng tâm lan rộng** trên từng ao trong `animate()`.
  - **2.5D Fallback:** Bổ sung 4 dải sóng lấp lánh và vòng gợn đồng tâm chuyển động.
- **Khắc phục vườn rau, vườn hoa & ngôi nhà bị nâng khỏi mặt đất ([farm3d.js](static/js/farm3d.js)):**
  - Thay các khối `BoxGeometry` rãnh đất phẳng nằm ngang (bị hở đầu dốc) bằng **`buildSlopedPolygonGeometry`** bám sát độ dốc từng mét của đồi cho cả **luống rau** và **luống hoa**.
  - Hạ độ cao gốc nhà `gy + 0.45 → gy`, tăng chiều sâu bệ móng đá chính (`5.2 m`) và bổ sung **`porchSkirt` / `washSkirt`** (`5.0 m`) ngay dưới hiên gạch hồng đào & góc rửa gạch xanh — **0% hở gầm**.
- Tăng phiên bản **`v6.27.2`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.27.2`, cache-bust `?v=6.27.2`).

---

## [v6.27.1] - 2026-12-31 (`2027_01`)
### Bỏ 760 Vòng Tròn Xanh Đánh Dấu Quanh Gốc Tiêu & Tách Ống Nhánh Tránh Cắt Qua Mái `Nhà ở / Kho / Chuồng gà`
- **Gỡ bỏ các hình tròn xanh dương dày đặc quanh gốc tiêu ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Nguyên nhân: đó **không phải béc phun**, mà là **vòng tròn đánh dấu vùng chọn `RingGeometry(2.1, 2.7)`** (3D) và `ctx.arc(..., 11)` (2.5D) lặp lại quanh cả `760` trụ tiêu mỗi khi đang chọn mục **`Tiêu`**.
  - **Đã sửa:** Chỉ vẽ vòng đánh dấu mảnh khi số cây ít (`<= 25`: `Sầu riêng`, `Ăn trái`, `Cau`). Với **`> 25` cây** (như `760` trụ tiêu), chuyển sang **1 đường viền mảnh bao quanh ranh khu đất chủ quản** (`LOT-CF-NHO`), trả lại nền đất và cây sáng thoáng 100%.
- **Ngăn ống nhánh dọc cắt xuyên `Nhà ở / Kho / Chuồng gà / Giếng nước` ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Thêm `splitRowSegmentsAroundYard()` tự tách các hàng cắt qua khuôn viên `infra.yard` ở `LOT-CF-NHO` (`H2`, `H3`, `H4`, `H5`) thành 2 đoạn gọn **(Bắc)** và **(Nam)** — giảm tổng ống nhánh từ `2.612 m` xuống **`2.360 m`** và **0%** ống đi đè qua mái nhà.
- Tăng phiên bản **`v6.27.1`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.27.1`, cache-bust `?v=6.27.1`).

---

## [v6.27.0] - 2026-12-31 (`2027_01`)
### 1 Hệ Thống Ống Chính Dùng Chung Toàn Khu (Cà Phê + Tiêu), Rải Tiêu Đúng Hướng Hàng & Đường Ống Mảnh Gọn
- **Thống nhất mỗi khu đất chỉ có 1 hệ thống ống chính dùng chung ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Bổ sung `hostPlotId` trong `getTargetTreesForZone()`, `getPlotHostIdsForCropZone()`, `getSharedHeaderCoord()`, và `mergeIntoSharedMainHeader()`.
  - Khi bấm **`⚡ Ghim ống chính`** (kể cả khi chọn `Tiêu` / `Sầu riêng` / `Ăn trái` / `Cau`), hệ thống chỉ giữ **duy nhất 1 ống chính nguồn** cho khu đất tương ứng (`CF-GIA`, `CF-TRUNG`, `CF-NHO`), không tạo thêm ống chính riêng từng loại cây.
  - Khi lọc xem riêng `Tiêu` / `Sầu riêng` / `Ăn trái` / `Cau`, `isInActiveZone()` vẫn hiển thị **1 ống chính dùng chung** của khu đất chứa cây đó để thấy rõ điểm nối T-joint.
  - Hoist `zoneCodes` lên phạm vi module để `mergeIntoSharedMainHeader()` và các thông báo toast dùng chung sạch sẽ (`0` `ReferenceError`).
- **Sửa thuật toán rải đường ống & béc tưới cho `Tiêu` ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Bỏ hoàn toàn cách cũ (đặt 1 béc lên cả `760` trụ tiêu & gom hàng ngang cắt chéo vườn cà phê).
  - Nay gom đúng theo **`row_orientation` của khu đất chủ quản** (`LOT-CF-NHO` chạy dọc Bắc–Nam giống hệt hàng cà phê), giãn béc theo bước `step` (mặc định **`9 m`**, giảm từ `760` béc chồng chéo xuống **`198` béc** trên **`24` ống nhánh mảnh** nối thẳng vào **1 `Ống chính chung CF-NHO`**, không tạo trùng khi rải thêm `Cà nhỏ`).
- **Thu nhỏ đường kính ống / béc & tắt `Vùng phun` mặc định ([demo_overlay.js](static/js/demo_overlay.js)):**
  - **3D WebGL:** `MAIN` **`0.16–0.24 m`** (cũ `0.49 m`), `BRANCH` **`0.08–0.12 m`** (cũ `0.24 m`), béc mảnh (`0.14–0.18 m`, chỏm `0.28 m`), điểm kéo nhỏ gọn (`0.56–0.85 m`), `showSpray = false` mặc định (khi bật độ mờ dịu `0.11`).
  - **2.5D Fallback:** `MAIN` `2.8 px` (cũ `4.4`), `BRANCH` `1.4 px` (cũ `2.8`), béc `2.7 px` (cũ `4.6`), `rgba(56,189,248,0.12)`.
- Tăng phiên bản **`v6.27.0`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.27.0`, cache-bust `?v=6.27.0`).

---

## [v6.26.3] - 2026-12-30 (`2027_01`)
### Sửa Triệt Để Lỗi Nhân Màu Làm Tối `InstancedMesh` & Thiết Kế Lại Trụ Tiêu Gỗ Leo Lá Chân Thực
- **Sửa lỗi gốc làm tối cả bản đồ 3D WebGL ([farm3d.js](static/js/farm3d.js)):**
  - Three.js **nhân `material.color * instanceColor`** mỗi khi gọi `setColorAt()`. Trước đây cả **5** `InstancedMesh` (`canopyInst`, `topCanopyInst`, `frondInst`, `vineInst`, `collarInst`) đều đặt trùng màu lên `material.color` khiến màu bị **nhân bình phương tối sầm** (trụ tiêu nâu `0x9c6234` biến thành nâu đen socola, tán cà già cũng tối hơn thực tế).
  - Đổi toàn bộ `material.color` của các `InstancedMesh` dùng `setColorAt()` về **`0xffffff`**, trả lại đúng màu gốc tươi sáng cho **cà già / cà trung / cà nhỏ**, **hàng cau**, **lá tiêu** và **vòng chân đế tím**.
- **Thiết kế lại trụ tiêu chân thực, mảnh gọn & sáng thoáng trên 3D / 2.5D / 5D ([farm3d.js](static/js/farm3d.js), [streetview_2d.js](static/js/streetview_2d.js), [index.html](static/index.html), [demo_overlay.css](static/css/demo_overlay.css)):**
  - **Bỏ hoàn toàn** kiểu 3 hình tròn nâu chồng nhau và khối hộp vàng vuông thô trên đỉnh trụ.
  - **3D WebGL (`buildPlotPepperTrees3D`):** **Trụ gỗ nâu sáng mảnh** (`3.7m`, `0xd4a373`) + đầu trụ bo tròn tự nhiên (`0xe6ccb2`) + **2 vòng xoắn dây tiêu gỗ** + **3 cụm lá tiêu xanh tươi** thưa thoáng + **gié tiêu rủ nhỏ** (đỏ chín / vàng) + **vòng chân đế tím sáng** (`0xa855f7`).
  - **2.5D Fallback & 5D Street View:** **Trụ gỗ nâu sáng thuôn dần có vân gỗ** và đầu bo tròn + **dây leo xoắn chữ S** bám sát trụ + **cặp lá tiêu hình tim xanh bóng** (có gân giữa, đung đưa nhẹ theo gió) + **chuỗi gié tiêu rủ 4 hạt** (xanh/vàng/đỏ) + **vòng chân tím nổi bật**.
  - Cập nhật chú thích **`#hud-crop-legend`** thành **`Tiêu (trụ gỗ nâu • lá leo • chân tím)`**.
- Tăng phiên bản **`v6.26.3`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.26.3`, cache-bust `?v=6.26.3`).

---

## [v6.26.2] - 2026-12-30 (`2027_01`)
### Luống Rau / Luống Hoa Chân Thực Có Gió Lung Lay & Trụ Tiêu Màu Nâu Sáng Ấm (Giữ Chân Đế Tím)
- **Nâng cấp luống rau & luống hoa chân thực kèm hiệu ứng gió thổi lung lay ([farm3d.js](static/js/farm3d.js), [streetview_2d.js](static/js/streetview_2d.js)):**
  - **3D WebGL (`farm3d.js`):** Thay hoàn toàn các khối lập phương `BoxGeometry` cũ bằng **viền gỗ + 4 rãnh đất vồng**; **40 bụi rau lá xòe 5 cánh** (nhân lá xanh non `#bef264`) và **36 khóm hoa** (lá nền + thân xanh + **5 cánh hoa xòe** đỏ/vàng/hồng + nhụy vàng `#f59e0b`). Toàn bộ đưa vào `this.swayingGarden3D` để **đung đưa nhịp nhàng theo sóng gió** ngay trong vòng lặp `animate()`.
  - **2.5D Fallback (`farm3d.js`):** Vẽ rãnh đất vồng, bụi rau nhiều lá xòe và hoa 5 cánh nhụy vàng lung lay mượt theo `elapsed`.
  - **5D Street View (`streetview_2d.js`):** Bỏ hẳn ô oval xanh phẳng & bông hoa hình kẹo mút cũ; dựng rãnh đất vồng, **bụi rau cải/xà lách 5 lá có gân**, **khóm hoa 5 cánh có cuống uốn cong + nụ phụ + nhụy vàng** và dao động liên tục theo sóng gió (`performance.now()`).
- **Đổi màu trụ tiêu sang màu nâu sáng ấm, giữ nguyên vòng chân đế tím ([farm3d.js](static/js/farm3d.js), [streetview_2d.js](static/js/streetview_2d.js), [index.html](static/index.html), [demo_overlay.css](static/css/demo_overlay.css)):**
  - Thay màu xanh ngọc tối (`0x0f766e` làm tối mảng lớn bản đồ khi có `760` trụ) sang **nâu gỗ ấm sáng**: **`0xc48f5a`** (lõi trụ) / **`0x9c6234`** (thân tiêu kèm `emissive` ấm) trên 3D WebGL, **`#b07542` / `#9a6334` / `#d9a973`** trên 2.5D & 5D; giữ nguyên **mũ vàng kem**, **chùm quả đỏ/vàng** và **vòng chân đế tím (`0x9333ea` / `#9333ea`)** để phân biệt rõ với cây cà phê.
  - Cập nhật chú thích **`#hud-crop-legend`** thành **`Tiêu (trụ nâu mũ vàng • chân tím)`** kèm dải màu nâu.
- Tăng phiên bản **`v6.26.2`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.26.2`, cache-bust `?v=6.26.2`).

---

## [v6.26.1] - 2026-12-30 (`2027_01`)
### Tách Biệt Rõ Trụ Tiêu & Cà Phê (3D/2.5D/5D), Làm Sáng Màu Khu Cà Già & Sửa Nút `Lùi` Đi Dạo 5D
- **Phân biệt tức thì cây cà phê và trụ tiêu kể cả khi thêm hàng trăm trụ ([farm3d.js](static/js/farm3d.js), [streetview_2d.js](static/js/streetview_2d.js), [index.html](static/index.html), [demo_overlay.css](static/css/demo_overlay.css)):**
  - Chuyển `buildPlotPepperTrees3D` sang **`InstancedMesh`** (hiệu năng mượt kể cả **`760+` trụ**, giữ nguyên raycast bấm chọn/di chuyển/xóa).
  - Thiết kế đồng nhất trên **3D WebGL**, **2.5D Fallback** và **bổ sung mới trong 5D Street View** (trước đó `streetview_2d.js` chưa vẽ trụ tiêu!): **trụ bê tông xám sáng cao thon lộ đỉnh + mũ vuông vàng kem + dây lá tiêu hẹp xanh ngọc (`teal-emerald`) + chùm tiêu đỏ/vàng + vòng chân đế tím gọn** (`#9333ea`) — tách biệt hoàn toàn với bụi cà phê tròn xanh lá.
  - Thêm nhãn chú thích gọn **`#hud-crop-legend`** góc dưới phải bản đồ (tự ẩn khi mở drawer, Đi dạo 5D hoặc trên màn hình nhỏ).
- **Làm sáng màu `Khu cà già` ([farm3d.js](static/js/farm3d.js), [streetview_2d.js](static/js/streetview_2d.js)):**
  - Đổi tán cà già từ xanh quá tối (`0x14532d` / `#114226` / `#0f3f24`) sang xanh lá tươi sáng hơn (**`0x2f8e4a` / `0x57b863`** trên 3D WebGL kèm tăng nhẹ đèn `hemiLight`/`sunLight`/`rimLight` & `emissive`, **`#2b7a44` / `#52ad63`** trên 2.5D, **`#26733f` / `#389a53` / `#67c97e`** trên 5D Street View).
- **Sửa lỗi ẩn/cắt nút `Lùi` trong `Đi dạo 5D` ([streetview_2d.js](static/js/streetview_2d.js)):**
  - Đo chính xác mép trên `#ov-hike-dock` qua `getBoundingClientRect().top` (thay vì `Math.max(horizonY + 96, h - dockH - 18)` vốn đẩy nút chìm xuống sau thanh dock), đặt `backY = safeBottom - 36`, `sideRowY = safeBottom - 70`, `fwdY = safeBottom - 104` — nút **`∨ Lùi`** và nhãn **`"Lùi"`** hiển thị `100%` trên cả `1440×900` và `1280×680`.
- Tăng phiên bản **`v6.26.1`** (cập nhật luôn cache-bust **`streetview_2d.js?v=6.26.1`** trong [demo_overlay.js](static/js/demo_overlay.js), `Clear-Site-Data` cho `X-TP-Fresh != 6.26.1`).

---

## [v6.26.0] - 2026-12-30 (`2027_01`)
### Xác Nhận Xóa / Báo Cây Chết Ngay Trong Bảng Thông Tin & Nhập Nhanh Hàng Loạt Siêu Tốc
- **Xác nhận inline thay thế hoàn toàn popup `confirm()` / `prompt()` ở đầu trình duyệt ([index.html](static/index.html), [app.js](static/js/app.js)):**
  - Trong `#modal-tree-action`: bấm **`🗑️ Xóa cây`** mở khung xác nhận **`#ta-confirm-delete`** (`✓ OK, Xóa` / `Huỷ`) ngay bên trong modal; bấm **`🍂 Báo cây chết`** mở khung **`#ta-confirm-dead`** (ô nhập lý do `#ta-dead-reason` + `✓ OK, Báo chết` / `Huỷ`) ngay bên trong modal — không còn hộp thoại trình duyệt ở đầu trang.
  - Trong `#modal-rows`: bấm nút **`✕`** xóa hàng đổi trực tiếp cụm thao tác của dòng sang **`[OK]` / `[Huỷ]`** ngay trong ô thao tác (`span.row-act-confirm`), không dùng `confirm()`.
- **Nhập nhanh hàng loạt & lưu siêu tốc trong `Quản Lý Hàng Cây` ([app.py](app.py), [index.html](static/index.html), [styles.css](static/css/styles.css), [app.js](static/js/app.js)):**
  - Thêm API **`PUT /api/plots/{plot_id}/rows/bulk`** cập nhật nhiều hàng cây trong **1 transaction nguyên tử**, tự tính lại tổng số cây của khu và ghi 1 bản `audit_log`.
  - Bổ sung thanh **`#rows-bulk-bar`** (`⚡ Nhập nhanh:` chọn loài cây, số lượng, `Từ hàng … đến …`, **`⚡ Áp dụng`**, **`💾 Áp dụng & Lưu ngay`**) và nút **`#btn-save-all-rows`** (`💾 Lưu tất cả (N hàng)`).
  - Nút `−`/`+` cập nhật tức thì **`0 ms`** ở phía giao diện (không gọi mạng từng cú bấm), hỗ trợ **`Shift + bấm`** để tăng/giảm `±5`, phím **`Enter`** để lưu, đánh dấu vàng `tr.row-dirty` cho hàng đang sửa và cập nhật tổng số cây theo thời gian thực.
  - Sửa `#modal-rows #rows-modal-subtitle` sáng rõ chữ trắng trên nền xanh dương (`color: rgba(255,255,255,0.94) !important`).
- Tăng phiên bản **`v6.26.0`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.26.0`, cache-bust `?v=6.26.0`).

---

## [v6.25.0] - 2026-12-30 (`2027_01`)
### Chỉnh Sửa Ống Chính Linh Hoạt Toàn Diện (8 Công Cụ + Chọn Từ Danh Sách) & Định Tuyến Gọn Cụm Hàng Tiêu / Sầu Riêng / Ăn Trái
- **Sửa lỗi ống chính tràn zigzag qua các nhánh rẽ phụ của vườn ([demo_overlay.js](static/js/demo_overlay.js)):**
  - **`⚡ Ghim ống chính [nguồn] → [Tiêu / Sầu riêng / Ăn trái / Cau]`** nay chỉ đi **1 tuyến ống chính ngắn, vuông góc gọn gàng** từ nguồn nước tới đầu cụm hàng gần nhất (ví dụ `Ao 2 → Tiêu`: **`65 m`, `2 mốc`**, thay vì **`435 m` zigzag** qua cả 20 trụ tiêu).
  - **`Rải tự động`** cho cụm cây (`Tiêu`, `Sầu riêng`, `Ăn trái`, `Cau`) **gom đúng các cụm hàng tách biệt**, vẽ **ống nhánh PE Ø16 gọn dọc từng hàng** và nối các cụm bằng **ống nối chữ L dọc mép** (không còn đường chéo cắt ngang giữa vườn cà phê).
- **Chỉnh sửa ống chính & ống nhánh linh hoạt toàn diện ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Nâng cấp mục **`3. Di chuyển / Sửa đối tượng`** lên **8 nút chỉnh nhanh**: **`+ Kéo dài 5m`**, **`− Thu ngắn 5m`**, **`+ Điểm uốn`**, **`− Xóa điểm uốn`**, **`✂️ Cắt đôi ống`**, **`⇄ Chính/Nhánh`** (đổi tức thì PVC Ø49 ↔ PE Ø16), **`↳ Vẽ tiếp đầu cuối`**, và **`⇄ Đảo 2 đầu`**.
  - **Tự động chọn ống vừa tạo** ngay sau khi bấm `⚡ Ghim ống chính` hoặc `Hoàn tất` để kéo chỉnh tức thì.
  - **Bấm trực tiếp tên xanh của ống / bơm / van / béc trong `#irr-pinned-list`** để chọn, tô vàng, mở 8 nút sửa & tự focus camera vào đúng đoạn ống đó; theo dõi `ov.selectedNodeIdx` khi bấm chấm vàng để xóa đúng điểm uốn đang chọn.
- Tăng phiên bản **`v6.25.0`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.25.0`, cache-bust `?v=6.25.0`).

---

## [v6.24.1] - 2026-12-30 (`2027_01`)
### Nối Kín Ống Chính Với Mọi Ống Phụ, Rải Đủ 100% Hàng Cây & Sửa Hiển Thị Số Lượng Trong `Quản lý hàng cây`
- **Nối kín ống chính với mọi ống phụ ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Khi bấm **`Rải tự động`**, hệ thống tự tạo thêm **ống gom chính (`HDR-CF-GIA` / `HDR-CF-TRUNG` / `HDR-CF-NHO`, PVC Ø49)** chạy dọc/ngang đầu các hàng và **gắn trực tiếp điểm đầu của mọi ống nhánh (`BR-...`) đúng tại T-joint** trên ống gom (đồng thời tự nối vào ống chính nguồn `Ao 1 / Ao 2 / Giếng` nếu đã ghim) — **0% hở**.
- **Rải đủ 100% các hàng cây ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Gom toàn bộ cây vào từng hàng thực tế (`rowClusters` theo đúng `rowStep`) trước khi rải béc; đặt béc độc lập trên **từng hàng** (mỗi hàng ít nhất 1 béc, không bị bước `9 m` bỏ sót hàng kế bên hay bỏ hàng ngắn ở rìa phải).
  - Xác minh thực tế: **`Khu cà nhỏ`** đạt **`21` hàng / `148` béc / `Ống gom CF-NHO 108 m`** (phủ kín từ rìa trái đến rìa phải); **`Khu cà già`** đạt **`36` hàng / `204` béc / `Ống gom CF-GIA 143 m`** (**`0 cây` chưa tưới**).
- **Sửa lỗi mất số & nút mờ trong **`#modal-rows`** ([styles.css](static/css/styles.css)):**
  - Sửa `.row-qty-input` (`color: #fff` trên nền trắng) → **chữ `#0f172a` sắc nét trên nền `#ffffff`, viền `#94a3b8`**, rộng `46 px`; sửa `.row-qty-btn` (`−` / `+`) sang xanh navy `#1e3a8a` trên nền `#eff6ff`; làm sáng mô tả phụ & nút đóng `✕` trên thanh tiêu đề xanh dương.
- Tăng phiên bản **`v6.24.1`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.24.1`, cache-bust `?v=6.24.1`).

---

## [v6.24.0] - 2026-12-30 (`2027_01`)
### Đổi `Hoàn tác` → `↩ Quay lại`, Kéo 2 Đầu / Di Chuyển / Thu Ngắn / Kéo Dài Ống & Thêm Khu `Tiêu`, `Sầu riêng`, `Ăn trái`, `Cau`
- **Đổi toàn bộ chữ `Hoàn tác` → `↩ Quay lại` ([demo_overlay.js](static/js/demo_overlay.js)):** cập nhật nhãn nút `#irr-undo` và toàn bộ thông báo toast; đổi tên công cụ `Chọn / Kéo` → **`Di chuyển / Sửa`**.
- **Di chuyển ống, kéo 2 đầu, kéo dài / thu ngắn & thêm điểm uốn trên cả 3D WebGL & 2.5D Fallback ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Khi ở chế độ **`Di chuyển / Sửa`**, **mọi đường ống** luôn hiện **chấm xanh lá (đầu bắt đầu)** và **chấm cam (đầu cuối)** — kéo trực tiếp để đổi hướng, kéo dài hoặc thu ngắn ống. Khi bấm chọn 1 ống sẽ hiện thêm **chấm vàng giữa** để uốn cong quanh cây/công trình.
  - Kéo **thân ống (`PIPE_BODY`)** để **di chuyển nguyên đường ống** sang vị trí mới; kéo bơm/van/béc trực tiếp trên cả 3D WebGL và 2.5D.
  - Bổ sung 4 nút chỉnh nhanh khi chọn ống trong mục **`3. Di chuyển / Sửa đối tượng`**: **`+ Kéo dài 5m`**, **`− Thu ngắn 5m`**, **`+ Điểm uốn`**, **`⇄ Đảo 2 đầu`** kèm dòng hiển thị **`Chiều dài: ... m`**.
- **Mở rộng bộ chọn khu vực thiết kế ống & béc theo loại cây ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Bổ sung **4 khu cây mới** vào `#irr-target-zone`, `#irr-auto-plot` và lưới 2 hàng × 4 nút chọn nhanh: **`Hồ tiêu`**, **`Sầu riêng`**, **`Cây ăn trái (Xoài, Cam, Ổi...)`**, **`Hàng cau`**.
  - Tự động gợi ý bán kính phun hợp lý (`3,5 m` tiêu · `5,5 m` sầu riêng · `4,5 m` ăn trái · `3,0 m` cau), vẽ vòng highlight cyan quanh đúng các cây của nhóm đó, tự định tuyến ống chính từ `Ao 1 / Ao 2 / Giếng` đến từng cây và cô lập riêng thống kê/hiển thị.
- Tăng phiên bản **`v6.24.0`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.24.0`, cache-bust `?v=6.24.0`).

---

## [v6.23.1] - 2026-12-30 (`2027_01`)
### Cô Lập Triệt Để Ống & Béc Theo Từng Khu Vực & Đồng Nhất Kiểu Chữ In Đậm Nét Mảnh
- **Sửa triệt để lỗi chọn `Khu cà nhỏ` nhưng vẫn hiện / dính ống & béc của `Khu cà già` ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Chuyển sang lưu trữ **`tp_farm_irr_overlay_plans_v2`** với phương án mặc định **trống hoàn toàn** (không tự nạp ống/béc mẫu bên `CF-GIA`).
  - Thêm bộ hàm **`pointInPoly`**, **`inferPlotIdAt`**, **`getItemZone`**, **`isInActiveZone`** lọc đồng bộ **bản đồ 3D WebGL**, **2.5D Fallback**, **thống kê tổng hợp (`computeStats`)**, và **danh sách `#irr-pinned-list`** theo đúng **`ov.targetZone`** đang chọn (ẩn hoàn toàn ống nhánh, béc và vòng cam của khu khác).
  - **`Rải tự động`** xóa sạch béc & ống nhánh cũ của **riêng khu đang chọn** rồi mới tạo mới (lọc theo đúng đa giác `polygon_xz`); **`⚡ Ghim ống chính Ao 2 → CF-NHO`** chạy thẳng vào bên trong `Khu cà nhỏ`; bổ sung nút **`Xóa ống & béc của Khu ...`** (`#irr-del-zone`).
- **Đồng nhất kiểu chữ in đậm nét mảnh, dễ đọc tiếng Việt ([styles.css](static/css/styles.css), [demo_overlay.css](static/css/demo_overlay.css)):**
  - Chuẩn hóa font stack hệ thống + `-webkit-font-smoothing: antialiased`.
  - Đồng nhất **`font-weight: 600`** cho **cả tab đang chọn và tab không chọn** trên menu trái (nhận diện tab đang chọn bằng viền xanh `2.5px`, badge xanh và bóng nhẹ, không còn chữ dày `800` cạnh chữ mảnh `600`).
  - Hạ các mức `font-weight: 800/900` quá dày trên nút, nhãn, tiêu đề bảng/panel về **`600`**, giữ **`700`** gọn sắc cho tiêu đề chính và con số KPI.
- Tăng phiên bản **`v6.23.1`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.23.1`, cache-bust `?v=6.23.1`).

---

## [v6.23.0] - 2026-12-30 (`2027_01`)
### Chọn Khu Vực Thiết Kế Ống & Béc, Bấm Trực Tiếp Mọi Loại Cây & Chức Năng Báo Cây Chết / Thay Cây / Trồng Mới
- **Chọn khu vực thiết kế ống & béc ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Thêm khối **`🎯 Khu vực thiết kế ống & béc`** ngay đầu bảng **`Ghim ống nước & Béc tưới`** gồm dropdown **`#irr-target-zone`** + 4 nút nhanh (**`Tất cả`**, **`Cà già`**, **`Cà trung`**, **`Cà nhỏ`**), đồng bộ trực tiếp với `#irr-auto-plot`, tự zoom camera và **tô viền highlight cyan quanh khu đang chọn** trên cả **3D WebGL** và **2.5D Fallback**.
  - Nút **`⚡ Ghim ống chính [nguồn] → [khu]`** và **`Rải tự động`** tự định tuyến đúng vào khu đang chọn (hoặc cả 3 khu khi chọn `Tất cả`).
- **Bấm trực tiếp MỌI loại cây trên bản đồ ([farm3d.js](static/js/farm3d.js)):**
  - Hỗ trợ raycast & click trực tiếp cho **tất cả các nhóm cây**: **Cây cà phê** (`InstancedMesh` / 2.5D), **Cây cau** (`arecaHitMeshes` / 2.5D), **Trụ tiêu** (`pepperTreeMeshes` / 2.5D), và **Cây đặc biệt / tự ghim** (`specialTreeMeshes` / 2.5D / nhãn SVG).
  - *Sửa lỗi QA:* bổ sung khởi tạo `coffeeRenderItems` & `arecaRenderItems` trước nhánh `if (!this.webglReady)` để bản đồ 2.5D Fallback cũng bấm trực tiếp được từng cây cà phê & cây cau.
- **Hộp thoại thống nhất **`#modal-tree-action`** với đầy đủ 5+ thao tác ([app.py](app.py), [index.html](static/index.html), [app.js](static/js/app.js)):**
  - **`↔️ Di chuyển trên bản đồ`**, **`🍂 Báo cây chết`** (đổi tán nâu khô + vòng đỏ nhận diện ngay trên bản đồ, kèm nút **`🌿 Khôi phục cây sống`**), **`🔄 Thay bằng cây khác`** (ẩn cây cũ & trồng cây loài mới đúng tọa độ cũ), **`🌱 Trồng cây mới`** (trồng ngay cạnh HOẶC chọn điểm trên bản đồ), **`↺ Về vị trí gốc`**, **`✏️ Sửa tên / ghi chú`** (cây ghim), và **`🗑️ Xóa cây`**.
  - Lưu bền vững trạng thái cây trong bảng `meta` (`tree_overrides_json`, đồng bộ Turso & snapshot sao lưu) qua 3 API mới: **`PUT /api/tree-overrides`**, **`DELETE /api/tree-overrides/{tree_key}`**, **`POST /api/trees/replace`**.
- Tăng phiên bản **`v6.23.0`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.23.0`, cache-bust `?v=6.23.0`).

---

## [v6.22.0] - 2026-12-30 (`2027_01`)
### Sửa Nút Hoàn Tác Ống Nước / Giếng, Nút Mũi Tên Ẩn Thanh Menu Trái & Bấm Trụ Tiêu Để Di Chuyển / Xóa
- **Sửa nút `Hoàn tác` khi vẽ ống chính / ống nhánh & nối từ Giếng nước ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Bổ sung hàm **`syncUndoBtn()`** tự mở khóa **`#irr-undo`** ngay khi có điểm nháp (`ov.draftPipe.pts.length > 0`) hoặc có thao tác trong `ov.undoStack`.
  - Bấm **`Hoàn tác`** (hoặc `Ctrl + Z`) khi đang vẽ sẽ gỡ từng điểm chấm cuối cùng của đường ống kèm cập nhật số điểm trực tiếp trên `#irr-pipe-hint-txt`; nếu không ở chế độ vẽ sẽ hoàn tác thao tác gần nhất (kể cả **`⚡ Tự ghim ống chính từ Giếng nước`**).
- **Thêm nút mũi tên ẩn / hiện thanh menu trái ([index.html](static/index.html), [styles.css](static/css/styles.css), [app.js](static/js/app.js)):**
  - Nút **`‹`** (`#btn-sidebar-collapse`) ở đầu thanh menu trái và nút **`›`** (`#btn-sidebar-expand`) trên thanh tiêu đề trên cùng khi thu gọn — mở rộng bản đồ & bảng lên toàn màn hình **`1440 px`**, tự lưu trạng thái vào `localStorage` và tự động gọi `resize` cho khung 3D/2.5D & Chart.js.
  - Tăng độ ưu tiên CSS (`#app-sidebar` `display: none !important`) để ghi đè `html[data-theme="light"] .sidebar`.
- **Bấm trực tiếp trụ tiêu trên bản đồ để Di chuyển / Về mặc định / Xóa ([app.py](app.py), [farm3d.js](static/js/farm3d.js), [index.html](static/index.html), [app.js](static/js/app.js)):**
  - Lưu tọa độ trụ tiêu đã di chuyển trong bảng `meta` (`pepper_pole_positions`, tự động đi kèm `/api/bootstrap` và bản snapshot sao lưu) với 3 API mới: **`PUT /api/pepper-positions`**, **`DELETE /api/pepper-positions/{pos_key}`**, **`POST /api/pepper-poles/delete`** (xóa 1 trụ tiêu, giảm `plot_rows.pepper_count`, đồng bộ lại tổng lô & dịch lại khóa vị trí các trụ phía sau trong cùng hàng).
  - Thêm hộp thoại **`#modal-pepper-pole`** (`🌶️ Quản lý trụ tiêu`) mở khi bấm trực tiếp lên trụ tiêu ở cả **3D WebGL** và **2.5D Fallback** với 3 nút: **`↔️ Di chuyển trên bản đồ`**, **`🔄 Về vị trí mặc định`** (khi đã dời), và **`🗑️ Xóa trụ tiêu này`**.
- **Sửa lỗi phát hiện qua QA:** gỡ bỏ đoạn bắt click trụ tiêu (`mx`/`my`) bị chèn nhầm vào `renderFallback25D()` tại `farm3d.js:3119`, khôi phục 0 lỗi JS.
- Tăng phiên bản **`v6.22.0`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.22.0`, cache-bust `?v=6.22.0`).

---

## [v6.21.1] - 2026-12-30 (`2027_01`)
### Sửa Chồng Lấn Thanh HUD, Chọn Nguồn Nước Ao 1 / Ao 2 / Giếng, Sửa Ghim Ống Nhánh / Béc Tưới & Sửa Chính Tả `Cây cà phê`
- **Hết chồng lấn thanh công cụ HUD ([demo_overlay.css](static/css/demo_overlay.css)):**
  - Tăng khoảng chừa phải cho `.hud-top-left` lên `calc(100% - 344px)` khi đóng drawer; khi mở `#plot-inspector-drawer`, đẩy `#ov-hud-top-right` xuống hàng thứ 2 gọn gàng (`top: 62px; right: 386px;`, trên màn rất rộng `>= 1680px` giữ 1 hàng với `max-width: calc(100% - 728px)`), và tự hạ `#irr-demo-panel` (`top: 108px`) trên màn `<= 1340px` khi mở đồng thời cả 2 bảng — **0 px đè nút ở cả `1440×900` và `1280×800`**.
- **Chọn nguồn nước bơm chính ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Thêm hộp chọn **`#irr-source-select`** ngay trong mục 1 **`Ghim ống nước & Béc tưới`**: **`Ao 1 (7×12m = 84 m²)`**, **`Ao 2 (5×15m = 75 m²)`**, và **`Giếng nước (bơm trực tiếp)`**.
  - Nút **`⚡ Tự ghim ống chính từ ...`** đặt máy bơm đúng vị trí nguồn đã chọn và đi tuyến ống chính bám theo đường nội bộ, gắn nhãn nguồn trong danh sách đã ghim (`Bơm Ao 2`, `Ống chính (Ao 2)`, `Bơm Giếng nước`...).
- **Sửa lỗi ghim béc / van / bơm / ống nhánh không hoạt động trên Chrome WebGL ([demo_overlay.js](static/js/demo_overlay.js), [farm3d.js](static/js/farm3d.js)):**
  - Sửa lỗi chí mạng `f3d.webglAvailable` → **`f3d.webglReady`** ở khối sự kiện chuột (nguyên nhân khiến trước đó chỉ nút tự ghim ống chính hoạt động).
  - Thêm **raycast trực tiếp lên `terrainMesh`**, chặn đặt nhầm khi kéo xoay camera (`moved > 6px`), hiển thị **nét vàng xem trước** khi đang chấm `Ống chính` / `Ống nhánh`, hỗ trợ click ghim/xóa trên cả **2.5D Fallback**, và luôn giữ hiển thị ống/béc đã ghim.
  - Bổ sung `body.ov-irr-drawing` (`pointer-events: none` trên nhãn khu/cây) + chặn `selectPlot` trên nhãn khu khi đang chọn công cụ ghim/xóa để bấm rải béc không tự bật mở `#plot-inspector-drawer`.
- **Sửa lỗi chính tả ([farm3d.js](static/js/farm3d.js), [seed_data.py](seed_data.py)):**
  - Đổi nhãn **`🌴 Cau cà phê`** → **`Cây cà phê`** kèm huy hiệu tròn trắng chứa icon SVG cà phê sắc nét (giữ nguyên `Trồng cau` ở dải hàng cau dọc đường).
- Tăng phiên bản **`v6.21.1`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.21.1`, cache-bust `?v=6.21.1`).

---

## [v6.21.0] - 2026-12-30 (`2027_01`)
### Sửa Lỗi Đè Thanh HUD Lên Khung Chi Tiết Khu Đất & Thêm Bấm Cây Để Sửa / Di Chuyển / Xóa Trực Tiếp
- **Hết đè thanh nút góc trên phải ([demo_overlay.css](static/css/demo_overlay.css)):**
  - Nâng `z-index: 60` cho `#plot-inspector-drawer`; khi mở khung chi tiết khu đất bên phải, thanh `.ov-hud-top-right` (`Ống & Béc`, `Nội thất`, `Ẩn KPI`, `Full`) tự động dịch sang trái (`right: 382px`, ẩn gọn trên mobile `<= 900px`) để không che nhãn trạng thái, tên khu hay nút đóng `✕`.
  - Tăng độ tương phản cho dòng phụ `#drawer-plot-variety` (`rgba(255,255,255,0.90)`) và nút đóng `#btn-close-drawer` trên nền xanh dương header.
- **Bấm trực tiếp vào cây trên bản đồ để Sửa / Di chuyển / Xóa ([app.py](app.py), [index.html](static/index.html), [farm3d.js](static/js/farm3d.js), [app.js](static/js/app.js)):**
  - Thêm API **`PUT /api/custom-trees/{tree_id}`** để cập nhật loại cây, tên, ghi chú và tọa độ mới khi di chuyển cây.
  - Gắn sự kiện click lên mọi nhãn cây trên bản đồ (`pointerEvents: 'auto'`, `cursor: 'pointer'`) và nút `✏️` trong danh sách cây đã ghim để mở hộp thoại **`#modal-pin-tree`** ở chế độ Sửa với 3 thao tác: **`💾 Lưu thay đổi`**, **`↔️ Di chuyển trên bản đồ`** (bấm vị trí mới để đặt lại), và **`🗑️ Xóa cây này`**.
- Tăng phiên bản **`v6.21.0`** (`Clear-Site-Data` cho `X-TP-Fresh != 6.21.0`, cache-bust `?v=6.21.0`).

---

## [v6.20.1] - 2026-12-30 (`2027_01`)
### Quả 3D Nổi Rõ Ngoài Tán Cây, Huy Hiệu Tròn Trắng Icon SVG & Bộ Xóa Ống Nước / Béc Tưới Đầy Đủ
- **Bổ sung quả nổi rõ theo đúng từng loài cây ([farm3d.js](static/js/farm3d.js)):**
  - Sửa lỗi quả 3D trước đó nằm *bên trong* vòm lá nên góc nhìn trên cao/nghiêng chỉ thấy khối xanh. Nay đặt **6–7 quả quanh mép ngoài tán + 2 quả sáng ngay trên đỉnh vòm** (Sầu riêng có gai & cuống nâu, Xoài vàng thon dài, Cam tròn rực, Ổi xanh ruột hồng nhạt).
  - Đặt icon SVG trái cây `15×15` trong **huy hiệu tròn trắng `21×21 px`** có bóng đổ nhẹ trên nhãn cây ghim để nhận diện ngay lập tức.
- **Đầy đủ chức năng xóa ống nước / béc tưới đã ghim ([demo_overlay.js](static/js/demo_overlay.js)):**
  - Mục **`5. Xóa nhanh ống nước / béc đã ghim`**: 4 nút xóa theo loại (**`Xóa tất cả béc`**, **`Xóa ống nhánh`**, **`Xóa ống chính`**, **`Xóa bơm & van`**) + nút **`🗑️ Xóa sạch toàn bộ đã ghim`** (có hỗ trợ **`Hoàn tác` / `Ctrl+Z`** và tự lưu `localStorage`).
  - **Danh sách đã ghim (`#irr-pinned-list`)**: hiển thị từng máy bơm, van, ống (Ø + mét dài), béc kèm nút **`Xóa`** riêng từng dòng.
  - Mở rộng vùng bắt bấm dự phòng **`3,8 m`** khi dùng công cụ **`Xóa`** trực tiếp trên bản đồ 3D.

---

## [v6.20.0] - 2026-12-29 (`2027_01`)
### Icon Cây SVG Theo Loài, 10 Gà Di Chuyển Trong Chuồng, Đường Nhựa Mặt Tiền & Ghim Ống Nước / Béc Tưới
- **Icon cây SVG sắc nét riêng cho từng loài ([farm3d.js](static/js/farm3d.js)):** thay thế emoji dễ lệch trên Windows (`🌳` sầu riêng, `🍈` ổi) bằng bộ **10 icon SVG `15×15`** (`getTreePinSvg`: Sầu riêng có gai, Xoài vàng, Cam, Ổi ruột hồng, Bơ, Mít, Hồ tiêu, Cà phê quả đỏ, Cau) an toàn HTML qua `escLabelText()`.
- **10 chú gà ta di chuyển mượt trong `Chuồng gà` ([farm3d.js](static/js/farm3d.js), [streetview_2d.js](static/js/streetview_2d.js)):** nâng từ 3 lên **10 gà (trống, mái, gà con)** có mào đỏ, mỏ cam, cánh, đuôi — **tự đi lại, quay hướng & mổ thóc bên trong hàng rào gỗ** đồng bộ trên cả **3D WebGL, 2.5D Fallback và `Đi dạo 5D`**.
- **Đường nhựa mặt tiền phía trước trang trại ([farm3d.js](static/js/farm3d.js), [streetview_2d.js](static/js/streetview_2d.js)):** thêm tuyến đường nhựa xám đậm có vạch vàng đứt nét chạy dọc phía Nam ngay trước **`Cổng sắt vào vườn`** (nối liền đường nhựa phía Tây sang Đông) trên **3D WebGL, 2.5D, `Đi dạo 5D` và Minimap**.
- **Ghim ống nước & béc tưới ([demo_overlay.js](static/js/demo_overlay.js), [streetview_2d.js](static/js/streetview_2d.js)):**
  - Nút **`💧 Ống & Béc`** (rút gọn gọn đẹp trên HUD), thêm nút **`⚡ Tự ghim ống chính từ Ao 1`**, **tự lưu `localStorage`** sau mỗi thao tác, sửa lỗi check `f3d.webglReady` để ống/béc hiển thị trên cả **Chrome WebGL 3D**, 2.5D, và **`Đi dạo 5D`**.
  - Sửa lỗi thứ tự khai báo `pushIfVisible` trong `streetview_2d.js` để `Đi dạo 5D` vẽ đầy đủ cổng, nhà, gà, đường nhựa và ống nước (`0` lỗi JS).

---

## [v6.19.1] - 2026-12-29 (`2027_01`)
### Màu Nền Pastel Đa Sắc Cho Các Tab Menu Trái Theo Mẫu PC Lâm Đồng
- **Cập nhật 7 nút menu trái ([styles.css](static/css/styles.css)):** mỗi tab có một khung nền & viền pastel nhẹ nhàng riêng biệt khớp mẫu PC Lâm Đồng (`#eff6ff` Xanh trời · `#ecfdf5` Bạc hà · `#fefce8` Vàng kem · `#eef2ff` Tím lavender · `#fff1f2` Hồng phấn · `#fff7ed` Cam đào · `#f0fdfa` Xanh cyan).
- **Trạng thái đang chọn:** giữ nguyên màu nền pastel từng tab kèm **viền xanh dương đậm `2.5px solid #2563eb`** và chữ `#0f172a` sắc nét (hỗ trợ hài hòa cả Chế độ Tối).
- Tăng phiên bản **`v6.19.1`** & cache-bust `?v=6.19.1`.

---

## [v6.19.0] - 2026-12-29 (`2027_01`)
### Hợp Nhất Triệt Để `Đi Dạo 5D` Bằng Engine `FarmStreetView` Duy Nhất (Bỏ Mã WebGL Cũ Chạy Đè)
- **Nguyên nhân gốc rễ đã xác minh:**
  1. `demo_overlay.js` có điều kiện `hike.sv.setVisible(!getEngine()?.webglReady || !!hike.forceSV)`: ở bản demo (tắt WebGL) thì chạy `FarmStreetView` (`streetview_2d.js`), còn trên **Google Chrome thật** (`webglReady === true`) lại **tắt `FarmStreetView`** và rơi về camera WebGL 3D cũ trong `farm3d.js`.
  2. `app.js` vẫn giữ listener cũ trên `#btn-view-walk` (`startWalkMode('GATE')` → `jumpToWalkSpot` tọa độ cũ `(6.5, 78.0)`), `[data-walk-spot]`, `#btn-tour-prev/next`, `[data-walk-dir]` chạy đè lên `demo_overlay.js`.
  3. `app.py` giữ whitelist cũ trong `Clear-Site-Data` khiến tab Chrome cũ không tự xả cache.
- **Giải pháp triệt để ([streetview_2d.js](static/js/streetview_2d.js), [demo_overlay.js](static/js/demo_overlay.js), [farm3d.js](static/js/farm3d.js), [app.js](static/js/app.js), [app.py](app.py)):**
  - Bật **`FarmStreetView` duy nhất trên MỌI trình duyệt** (`hike.sv.setVisible(true)`), gỡ bỏ logic camera/phím/vòng chỉ đường `WALK` cũ chạy đè trong `farm3d.js` và ủy quyền 1 đầu mối duy nhất qua `window.__tpEnterWalk5D / __tpEnterRow5D / __tpExitWalk5D / __tpJump5DSpot`.
  - Chuẩn hóa **tầm mắt đúng `1,6 m`** so với mặt đất ngay dưới chân (`camY = svElev + 1.6`), bám dốc mượt, không bay / không chui đất.
  - Bổ sung tốc độ **`0.5× / 1× / 2×`**, đảm bảo nhấn là chạy / thả là dừng ngay (bổ sung reset `blur`/`pointerup`/`pointercancel`), tự đóng `#ov-tree-card` khi thoát 5D, giới hạn rộng `#ov-hike-telemetry` trên Mobile tránh đè minimap.
  - Tăng phiên bản **`v6.19.0`**, thu hẹp `Clear-Site-Data: "cache"` cho mọi client chưa gửi `X-TP-Fresh: 6.19.0`.

---

## [v6.18.2] - 2026-12-29 (`2027_01`)
### Thu Gọn KPI Mọi Tab, Làm Đẹp Menu Trái, Xóa Sạch Nền Đen Chế Độ Sáng & Cải Tiến Đi Dạo 5D
- **Thu gọn ô KPI trên tất cả các tab ([styles.css](static/css/styles.css)):** chuyển `#kpi-strip .kpi-card` sang bố cục ngang **`58 px`** (giảm ~40–45 px chiều cao ở `Khu Cà`, `Chi phí`, `Sâu bệnh`, `Danh mục`) và gọn hóa `.hv-kpi-big` trên `Thu Hoạch & Lãi/Lỗ` (`font-size: 18px`, `white-space: nowrap` không rớt ký hiệu `₫`).
- **Menu trái thanh thoát ([styles.css](static/css/styles.css)):** bỏ viền vàng lệch góc bo tròn trên mục đang chọn; dùng pill xanh dương mượt `#2563eb → #1d4ed8`, nền sidebar `#f8fafc`, rê chuột `#e0ecff`.
- **Xóa sạch nền đen còn sót ở Chế độ Sáng ([styles.css](static/css/styles.css), [demo_overlay.css](static/css/demo_overlay.css)):**
  - Chuyển toàn bộ tiêu đề bảng `Thu Hoạch & Lãi/Lỗ` (`--hv-pnl-head-bg`, `--hv-season-head-bg`, `--hv-harvest-head-bg`), modal header và drawer header từ `#1F2937` sang **xanh navy hoàng gia `#1e3a8a → #1e40af`** chữ trắng.
  - Chuyển `#ov-hike-dock`, `#ov-hike-telemetry`, `#ov-sv-hint`, `#hk-junction-bar`, biểu đồ độ cao `.hk-profile-wrap`, `#ov-slope-card` và la bàn `.hud-compass` sang nền **trắng/xanh sáng** sạch sẽ (giữ nguyên nền trầm ở Chế độ Tối).
- **Củng cố `Đi dạo 5D` trên mô hình 3D WebGL ([farm3d.js](static/js/farm3d.js), [demo_overlay.js](static/js/demo_overlay.js)):**
  - Neo từng cột rào & nhà `Chuồng gà`, luống `Vườn rau`, `Vườn hoa` bám sát độ dốc đồi (`buildSlopedPolygonGeometry`) + thêm chân móng đá sâu cho `Nhà ở`, `Nhà kho`, `WC` để xóa sạch mảng đen lơ lửng dưới gầm.
  - Bổ sung **bấm trực tiếp mặt đường/đồi 3D để đi mượt tới đó**, tự đóng `#ov-tree-card` khi vào `Đi dạo 5D`, nâng `eyeH = 2.6`, `walkPitch = -0.02`, và thêm dải **6 nút `Đi nhanh`** (`Cổng`, `Nhà ở`, `Kho`, `Ao 1 & 2`, `Đường Đông`, `Đỉnh`).

---

## [v6.18.1] - 2026-12-29 (`2027_01`)
### Sửa Lỗi Đi Dạo 5D WebGL 3D & Nâng Cấp Bảng Màu Sắc Nét Theo PC Lâm Đồng
- **Sửa triệt để chế độ `Đi dạo 5D` trên Google Chrome WebGL ([farm3d.js](static/js/farm3d.js), [demo_overlay.js](static/js/demo_overlay.js)):**
  - **Thu nhỏ & làm phẳng mũi tên chỉ đường:** giảm đường kính vòng từ `5.3 m` xuống `~1.5 m`, hạ sát mặt đường (`y + 0.18`, bật `depthTest: true` để không xuyên qua cổng sắt), thưa mỗi `16.5 m` (thay vì `9.5 m`), chỉ hiện các mũi tên phía trước trong `42 m`, và đồng bộ `mainTourRoute` + `junctionDefs` theo bản vẽ mới (`Ngã 3 Ao 1 (-22, -6)`, `Ngã 3 Ao 2 (24, -8)`).
  - **Loại bỏ tường xanh đen lơ lửng chắn `Nhà ở`:** chuyển sân cỏ `yard` sang lưới bám độ dốc đồi `buildSlopedPolygonGeometry` và thêm chân móng đá cho `Nhà ở` để không hở gầm trên sườn dốc.
  - **Đồng bộ di chuyển & góc nhìn:** sửa ngược dấu kéo chuột (`walkYaw -= dx * 0.0045`), tắt vòng lặp bàn phím trùng trong `farm3d.js` khi `_externalWalkLoop` hoạt động, thêm bước ngay khi **bấm nhấp** `▲ Tới`/`▼ Lùi`/`↺ Trái`/`↻ Phải` (vẫn hỗ trợ nhấn giữ), đặt `FOV = 56`, `walkPitch = -0.05`, `eyeH = 2.05`, và ẩn nhãn khu/mốc xa khi đang đi bộ 5D.
- **Bảng màu sinh động lấy cảm hứng từ hệ thống Đối soát PC Lâm Đồng (qua `pcld-inspector` MCP) ([styles.css](static/css/styles.css), [demo_overlay.css](static/css/demo_overlay.css)):**
  - Dải tiêu đề liền mạch xanh dương đậm-tươi **`#1e3a8a → #2563eb`** chữ trắng, nút **`+ Thêm`** xanh ngọc **`#10b981 → #059669`**, nền trang **`#f1f5f9`**, khung nội dung trắng tinh nổi khối.
  - Sidebar trắng sạch, mục đang chọn gradient xanh dương **`#1d4ed8 → #2563eb`** kèm vạch nhấn vàng `#fbbf24`.
  - Thẻ KPI nền trắng gradient nhẹ với **viền đỉnh màu đậm 4px** (Xanh lá / Cam / Xanh dương / Tím / Đỏ), tiêu đề bảng xanh navy đậm **`#1e3a8a → #1e40af`** chữ trắng, giữ nguyên đầy đủ chế độ Tối.

---

## [v6.18.0] - 2026-12-29 (`2027_01`)
### Nâng Cấp Bản Đồ 3D/5D Theo Bản Vẽ Tay, Thiết Kế Tưới, Nhà Ở Xoay Dọc & Đi Dạo 5D Đa Nhánh
- **Tổng quan & Bố cục gọn ([demo_overlay.css](static/css/demo_overlay.css), [demo_overlay.js](static/js/demo_overlay.js), [index.html](static/index.html)):**
  - Gộp 5 thẻ KPI tab Tổng quan thành **1 hàng siêu gọn** (`54 px` desktop / `56 px` mobile, `<= 70 px`), bấm mở chi tiết (gồm diện tích 2 ao `84 + 75 = 159 m²`), thêm nút **`Ẩn KPI`** / **`Hiện KPI`** và **`⛶ Full`** mở rộng bản đồ `>= 75%` chiều cao màn hình.
  - Bổ sung thanh nút góc phải trên: **`💧 Tưới`**, **`🏠 Nội thất` / `🏠 Hiện mái`**, **`Ẩn KPI`**, **`⛶ Full`**.
- **Bản đồ thực địa theo bản vẽ tay ([seed_data.py](seed_data.py), [farm3d.js](static/js/farm3d.js), [app.py](app.py)):**
  - Cập nhật **duy nhất ranh hình học** (`active_boundary_xz`, `excluded_sold_zone`, 4 tuyến `internal_paths`, `areca_row`, `areca_east_strip`, `polygon_xz` 3 khu) qua cờ migration một lần `map_geometry_v6180` — **giữ nguyên `MAP_VERSION = "v4.0_tp_clean"` và 100% số liệu tài chính, hàng cây, số cây, tồn kho, thu hoạch**.
  - Cụm ao mới: `Ao 1` (`84 m²`), `Ao phân`, `Ao 2` (`75 m²`). Dịch nhẹ cây seed cũ `SP-ORANGE` ra khỏi `Ao phân` sang `(-65, -14)` (giữ nguyên toàn bộ `4` cây người dùng tự thêm `CT-*` và `SP-GUAVA`).
  - **Khu nhà ở xoay dọc Bắc–Nam:** `Chuồng gà` (hàng rào gỗ + gà giống thật), `Vườn rau`, `Nhà ở` (mặt tiền quay hướng Tây, có chế độ **`🏠 Nội thất`** mở mái xem bên trong), `Vườn hoa`, `WC`, **giữ nguyên `Giếng nước` mái che**, **`Nhà kho` thu gọn `5.0 × 5.6 m`** có cà phê bao quanh, **`Cổng sắt nhỏ`**.
  - Địa hình **ngọn đồi nhỏ hình cung** (`Cổng 687m → Nhà 696m → Đỉnh 711m → Bắc 688m`), biểu đồ **`⛰️ Mặt cắt dốc`** 2 đường cong SVG, sửa lỗi dấu la bàn 2.5D (`-this.fbCamera.yaw`), nâng cấp icon cây theo từng loài (`Cà phê`, `Hồ tiêu`, `Sầu riêng`, `Xoài`, `Cam`, `Ổi`).
- **Tự thiết kế hệ thống tưới (`💧 Tưới`) & Đi dạo 5D (`streetview_2d.js`):**
  - Thiết kế máy bơm, van, ống chính/nhánh, béc tưới, tự rải theo hàng, kéo thả, hoàn tác `Ctrl+Z`, lưu nhiều phương án trên `localStorage`, ước tính chi phí dự kiến (**không tự ghi vào chi phí thực**).
  - `Đi dạo 5D` đa nhánh (3 nhánh, 2 ngã 3 `Ao 1` & `Ao 2`), bắt đầu ngoài cổng sắt, đi tới/lùi/quay `180°`, bấm mặt đất để di chuyển, chọn Khu/Hàng/Cây để đi đến, cắt mặt phẳng gần liền mạch, bờ ao bê tông rõ & lọc cây không che ao.

---

## [v6.17.1] - 2026-12-28 (`2027_01`)
### Bổ Sung Dòng Tổng Cộng Cho Toàn Bộ Các Bảng Chi Phí & Sửa Màu Link Cột 2
- **Bổ sung dòng `Tổng cộng` (`.tp-total-row`) tại 9 bảng có chi phí ([app.js](static/js/app.js), [styles.css](static/css/styles.css)):**
  - `Chi phí → Tổng quan`: Cơ cấu chi phí mùa vụ (`Tổng cộng chi phí tính lãi / lỗ`).
  - `Chi phí → Kho vật tư`: **Sổ tồn kho** (`Mua vào`, `Xuất dùng`, `Tồn cuối`), **Phiếu mua** (VD: `30.000.000 ₫` cho `2 phiếu`), **Phiếu xuất** (tách ghi chú `Tiêu hao` / `TSCĐ`).
  - `Chi phí → Tài sản & khấu hao`: **Danh sách tài sản cố định** (`Mỗi tháng`, `Đã khấu hao`, `Còn lại`), **Khấu hao sửa chữa MMTB** (`Số tiền`, `Mỗi tháng`, `Đã phân bổ`, `Còn lại`), **Lịch sử báo hỏng & sửa chữa**, **Chi phí dùng ngay**.
  - `Chi phí → Nhật ký canh tác`: `Tổng cộng nhật ký canh tác`.
- **Sửa màu link xanh dương cột 2 ([styles.css](static/css/styles.css)):** các bảng có cột 1 là `Ngày` / `Kỳ` và cột 2 là tên (`Phiếu mua`, `Phiếu xuất`, `Sổ tồn kho`, `Chi phí dùng ngay`, `Nhật ký`, `Lịch sử báo hỏng`) giờ tô xanh dương **`#1D4ED8`** / **`#93C5FD`** đúng vào cột tên vật tư/nội dung thay vì cột ngày.

---

## [v6.17.0] - 2026-12-28 (`2027_01`)
### Phân Biệt Rõ Chữ Bấm Xem Được (`#1D4ED8` / `#93C5FD`) & Chữ Cố Định (`#111827`) Toàn Hệ Thống
- **Quy ước màu chữ nhất quán ([styles.css](static/css/styles.css), [index.html](static/index.html), [app.js](static/js/app.js)):**
  - **Chữ cố định** (tiêu đề, nhãn, ngày, số liệu chỉ xem, dòng tổng cộng): màu đen **`#111827`** (ghi chú **`#374151`**), không gạch chân, con trỏ chuột mặc định.
  - **Chữ bấm xem được (DUY NHẤT dùng xanh dương `#1D4ED8` sáng / `#93C5FD` tối):**
    - Đổi nhãn trạng thái không bấm được (`Đã khấu hao hết`) sang xám trung tính để dành riêng màu xanh dương cho phần tương tác.
    - Tên tài sản, tên vật tư, tên khoản chi, tên khu trong các bảng bấm được đổi sang xanh dương kèm chữ **`Xem ›`**, rê chuột gạch chân + đổi nền **`#DBEAFE`** (tối xanh dịu) + con trỏ bàn tay.
    - Thẻ tổng hợp bấm được (`Cảnh báo vận hành`, `Doanh thu`, `Chi phí tính lãi/lỗ`, 4 thẻ nhóm chi phí, 6 ô cấu thành chi phí, thẻ mobile tài sản) gắn chữ **`Xem chi tiết ›`** / **`Xem ›`** màu xanh dương.
    - **Các ô tab & nút lọc chưa chọn** đổi từ chữ đen/viền xám sang **chữ & viền xanh dương** để không nhầm với chữ cố định; nút đang chọn giữ nền đậm `#065F46` chữ trắng.
  - **Chú thích đầu bảng:** hiển thị rõ **`"Chữ xanh dương: bấm để xem chi tiết"`** trên bảng Tài sản cố định và toàn bộ các bảng chi tiết. Hoạt động tốt trên cả **điện thoại** và **chế độ tối** (`#93C5FD`).

---

## [v6.16.0] - 2026-12-28 (`2027_01`)
### Chế Độ Sáng Tương Phản Cao (WCAG AA ≥ 4.5:1) Trên Toàn Bộ Hệ Thống
- **Bảng màu chế độ sáng (`html[data-theme="light"]` trong [styles.css](static/css/styles.css), [app.js](static/js/app.js), [index.html](static/index.html)) — giữ nguyên chế độ tối, bố cục, chức năng & dữ liệu:**
  - **Chữ chính & số tiền `#111827`**, **chữ phụ / ghi chú / tên phụ dưới logo `#374151`**, **Doanh thu/lãi `#065F46`**, **Chi phí `#9A3412`**, **Lỗ `#991B1B`**. Loại bỏ toàn bộ chữ xanh nhạt trên nền trắng/xanh và màu inline `#fbbf24`/`#f87171`/`#fde68a`.
  - **Nền trang `#E5E7EB`**, **khung nội dung `#FFFFFF` viền `#9CA3AF`**, **dải tiêu đề trên đầu liền mạch cả khung logo trái & topbar phải nền `#DCFCE7` viền đáy `3px solid #065F46`**.
  - **Thẻ tổng hợp 4 màu nhạt phân biệt:** `#DCFCE7` (xanh lá), `#FFEDD5` (cam), `#DBEAFE` (xanh dương), `#EDE9FE` (tím), `#FEE2E2` (lỗ).
  - **Tiêu đề bảng toàn hệ thống:** nền **`#1F2937`**, chữ **`#FFFFFF`**.
  - **Menu trái:** nền **`#FFFFFF`**, **mục đang chọn tông nhạt `#D1FAE5`**, chữ **`#064E3B`** (tương phản `8.57:1`), viền `#16A34A` kèm vạch nhấn trái `4px solid #065F46`.
  - **Tab, nút lọc & nút thao tác:** tab/lọc đang chọn `#065F46` chữ trắng, chưa chọn trắng chữ đen viền `#4B5563`; nút **`Sửa chữa`** `#065F46` chữ trắng; nút **`Báo hỏng`** `#9A3412` chữ trắng; **thanh tiến độ khấu hao cao `11px`**, phần đã trích màu đậm.

---

## [v6.15.0] - 2026-12-28 (`2027_01`)
### Thiết Kế Lại Trang "Thu Hoạch & Lãi/Lỗ" (Màu Nền Nhẹ • Popup Chi Tiết 6 Khoản • Biểu Đồ SVG Ghi Số Trên Đầu Cột)
- **Bố cục mới theo bản demo đã duyệt ([index.html](static/index.html), [styles.css](static/css/styles.css), [app.js](static/js/app.js)):**
  - **3 thẻ lớn trên cùng** (ẩn thanh KPI chung khi đang mở tab Thu Hoạch để tránh trùng): **`Doanh thu`** (xanh lá nhạt, bấm vào xổ danh sách từng phiếu thu hoạch kèm nút `Sửa` & `Tới Sổ thu hoạch ↓`), **`Chi phí tính lãi/lỗ`** (cam nhạt, bấm mở 6 ô cấu thành), **`Lãi / Lỗ`** (xanh dương nhạt khi lãi / đỏ nhạt khi lỗ).
  - **Bấm từng ô trong 6 ô chi tiết chi phí** (`Xuất dùng vật tư`, `Chi phí trực tiếp`, `Khấu hao tài sản`, `Lỗ hỏng / thanh lý`, `Sửa chữa MMTB`, `Nhật ký canh tác`): bật **hộp thoại popup trực tiếp `#modal-pnl-cost-detail`** liệt kê chứng từ thật từ CSDL, không xổ bảng phía dưới.
  - **Bảng lãi / lỗ theo loại cây (nền trắng):** bỏ 5 thẻ loại cây trùng lặp; mặc định ẩn cây chưa có số liệu kèm nút **`Hiện tất cả`**; đầy đủ dòng tổng cộng & thẻ mobile.
  - **Biểu đồ so sánh (nền xám xanh nhạt, SVG offline):** `Doanh thu / Chi phí / Lãi-Lỗ` có nút chuyển **`Theo loại cây`** / **`Theo mùa vụ`** + biểu đồ **`Sản lượng theo loại cây (tấn)`**, **ghi số trực tiếp trên đầu mỗi cột** (cả cột nhỏ vẫn đọc rõ).
  - **So sánh các mùa vụ (nền tím nhạt):** thêm cột `So với vụ trước`, giữ ghi chú đối chiếu thực chi vs dự trù.
  - **Sổ thu hoạch (nền vàng kem):** nút `+ Ghi nhận thu hoạch`, `Sửa`, `Xóa` (hộp thoại xác nhận `#modal-confirm-delete-harvest` trước khi xóa mềm vào Thùng rác), `Xuất Excel CSV` (`Thu hoạch CSV` & `Lãi/Lỗ CSV`).
- **Trình bày:** Chữ tối thiểu `14px`, số tiền căn phải (`tabular-nums`), hỗ trợ đầy đủ cả chế độ **Sáng** & **Tối** (màu trầm tương ứng) và giao diện thẻ gọn trên điện thoại (`≤ 900px`).

---

## [v6.14.1] - 2026-12-28 (`2027_01`)
### Màu Nền Pastel Nhẹ Nhàng Cho Các Ô Tab, Nút Lọc, Nhãn Trạng Thái & Nút Sửa Chữa / Báo Hỏng
- **Màu nền dịu mắt cho cả chế độ Tối & Sáng ([styles.css](static/css/styles.css)):**
  - **5 tab Chi phí** (`Tổng quan`, `Kho vật tư`, `Tài sản & khấu hao`, `Nhật ký canh tác`, `Dự trù`): chuyển thành các ô bo góc có nền pastel nhẹ phân biệt rõ từng tab, viền mảnh và thanh nhấn đáy khi chọn.
  - **5 nút lọc trạng thái tài sản** (`Tất cả`, `Đang dùng`, `Đang hỏng`, `Đã khấu hao hết`, `Đã thanh lý`): nền pastel dịu theo đúng màu ý nghĩa từng trạng thái, giảm chói khi đang chọn.
  - **Nhãn trạng thái** (`Đang dùng` / `Đang hỏng` / `Đã khấu hao hết` / `Đã thanh lý`) & **2 nút thao tác** (`Sửa chữa` xanh ngọc dịu, `Báo hỏng` hổ phách dịu) tăng độ tương phản dễ đọc.
  - **Sửa lỗi hiển thị thanh tiến độ `%`:** đồng bộ selector `.asset-prog-bar` với `.asset-prog-track`, thêm `.asset-m-lbl` cho thẻ mobile và nới khoảng cách ngang cột bảng tránh sát chữ giữa `Còn lại` và `Trạng thái`.

---

## [v6.14.0] - 2026-12-28 (`2027_01`)
### Cải Tiến Tab "Tài Sản & Khấu Hao" (4 Thẻ KPI, Tiến Độ %, Tìm/Lọc, 2 Nút Sửa Chữa / Báo Hỏng & Lịch Từng Tháng)
- **4 thẻ tổng hợp đầu tab ([index.html](static/index.html), [app.js](static/js/app.js), [styles.css](static/css/styles.css)):** `Tổng nguyên giá`, `Đã khấu hao`, `Giá trị còn lại`, `Khấu hao tháng này` (tách `TS + SC`).
- **Danh sách tài sản 1 dòng/tài sản + tìm kiếm/lọc & thẻ Mobile:**
  - Cột `Tên`, `Ngày bắt đầu`, `Thời gian (tháng)`, `Mỗi tháng`, `Đã khấu hao` (số tiền + số tháng + thanh tiến độ `%`), `Còn lại` (số tiền + số tháng), `Trạng thái` (`Đang dùng` / `Đang hỏng` / `Đã khấu hao hết` / `Đã thanh lý`), `Thao tác` (**2 nút rõ ràng: `Sửa chữa` và `Báo hỏng`**).
  - Ô tìm kiếm theo tên tài sản + bộ lọc trạng thái dạng nút pill + giao diện thẻ riêng trên điện thoại (`<= 900px`).
- **Drawer chi tiết tài sản mở rộng (`openAssetDetailDrawer`):** 8 thông tin chính + `Tổng đã sửa`, gồm 2 tab con **`Khấu hao từng tháng`** (`Tháng`, `Số trích`, `Lũy kế`, `Còn lại`, làm nổi bật kỳ đang xem & làm mờ tháng đã dừng) và **`Hỏng & sửa chữa`** (banner tổng chi phí đã sửa + lịch sử sửa chữa + lịch sử báo hỏng/thanh lý).
- **Báo hỏng 3 lựa chọn & Khấu hao sửa chữa MMTB ([accounting_engine.py](accounting_engine.py), [app.py](app.py)):** Bổ sung `HOLD_BROKEN` (`Đang hỏng (chờ sửa)`) bên cạnh `REPAIR` (`Sửa dùng tiếp`, có ô `Ghi chú` & xem trước `Số tiền ÷ Số tháng`) và `DAMAGE` (`Thanh lý`). Bảng `Khấu hao sửa chữa máy móc thiết bị` hiển thị rõ **`Đã phân bổ`** & **`Còn lại`**.
- **Kiểm thử:** Bổ sung `test_14_asset_hold_broken_and_monthly_schedule` kiểm chứng chính xác mẫu **máy bơm `6.000.000 ₫` / `60 tháng` (đã KH `24 tháng` = `2.400.000 ₫`, còn `3.600.000 ₫` / `36 tháng`, `40%`)**, chuyển `ACTIVE → BROKEN → ACTIVE`, và **sửa `600.000 ₫` / `6 tháng` sau `2 tháng` (đã phân bổ `200.000 ₫`, còn `400.000 ₫`)**.

---

## [v6.13.0] - 2026-12-28 (`2027_01`)
### Phân Loại Tài Sản Dùng Lâu Khi Xuất Kho, Báo Hỏng 2 Hướng & Khấu Hao Sửa Chữa MMTB
- **Kho vật tư ([accounting_engine.py](accounting_engine.py), [app.py](app.py), [index.html](static/index.html), [app.js](static/js/app.js)):**
  - Phân loại vật tư **`Vật tư tiêu hao`** (`CONSUMABLE`) và **`Tài sản dùng lâu`** (`LONG_TERM_ASSET`) ở cả Phiếu mua & Phiếu xuất. Chưa xuất thì vẫn nằm trong tồn kho, chưa khấu hao.
  - Khi xuất **`Tài sản dùng lâu`**: hiện ô **`Thời gian khấu hao (tháng)`** (`12 / 24 / 36 / 60` hoặc tự nhập); tự tạo tài sản bên **`Tài sản & khấu hao`** bắt đầu trích ngay từ tháng xuất (`nguyên giá ÷ số tháng`); **không cộng cả giá trị xuất vào chi phí** (chỉ tính phần khấu hao, tránh tính trùng). Xóa mềm phiếu xuất tự xóa mềm tài sản liên kết.
- **Báo hỏng hợp nhất 2 hướng (`Sửa để dùng tiếp` / `Thanh lý`):** Mỗi tài sản đang dùng có nút **`Báo hỏng`** (`ngày hỏng`, `số lượng`, `lý do`) → chọn **`Sửa để dùng tiếp`** (`ngày sửa`, `nội dung`, `số tiền`, `số tháng phân bổ` mặc định `1 tháng`) hoặc **`Thanh lý`** (`tiền thu hồi`, tính lỗ/TN khác và ngừng khấu hao phần đã thanh lý từ tháng sau).
- **Mục riêng `"Khấu hao sửa chữa máy móc thiết bị"`:** Lưu lịch sử mọi lần hỏng & sửa; phân bổ chi phí sửa chữa riêng theo số tháng (VD: `600.000 ₫ ÷ 6 tháng = 100.000 ₫/tháng`), tài sản gốc vẫn khấu hao bình thường.
- **Kiểm thử:** `tests/test_core.py` bổ sung `test_13_long_term_asset_issue_and_repair_amortization` xác minh chính xác **máy bơm `6.000.000 ₫` / `60 tháng` = `100.000 ₫/tháng`**, **sửa `600.000 ₫` / `6 tháng` = thêm `100.000 ₫/tháng` trong 6 tháng** (tổng `200.000 ₫/tháng` T3–T8, quay về `100.000 ₫/tháng` từ T9).

---

## [v6.12.0] - 2026-12-28 (`2027_01`)
### Thiết Kế Lại Giao Diện Mục "Chi Phí" (5 Tab, Dự Trù 3 Bước, + Thêm Gọn & Tách 3 Khu Cà Phê)
- **Đầu trang dùng chung gọn gàng ([index.html](static/index.html), [app.js](static/js/app.js), [styles.css](static/css/styles.css)):**
  - Gộp thanh thao tác nhanh cũ và 6 nút rời thành **1 nút `+ Thêm ▾`** (`Mua vào`, `Xuất sử dụng`, `Chi phí / Tài sản`, `Nhật ký canh tác`, `Doanh thu / Thu hoạch`, `Báo sâu bệnh`) và menu phụ **`Khác ▾`** (`Xuất Excel CSV`, `Lưu sao lưu`, `Thêm vật tư vào kho`).
  - Đầu trang chỉ giữ **3 thẻ tài chính** (`Doanh thu`, `Chi phí tính lãi/lỗ`, `Lãi / Lỗ`); chuyển **Diện tích, số cây, ao (`159 m²`)** và **Cảnh báo vận hành** về trang **`Tổng quan`**.
- **5 tab Chi phí (mỗi lần chỉ hiện 1 tab):** `Tổng quan` (4 nhóm chi phí + tách riêng Cà phê chung / già / trung / nhỏ) · `Kho vật tư` (gộp `Sổ tồn kho` / `Phiếu mua` / `Phiếu xuất` / `Mức cảnh báo`) · `Tài sản & khấu hao` (gồm báo hỏng/sửa chữa & chi phí dùng ngay) · `Nhật ký canh tác` · `Dự trù`.
- **Tab Dự trù 3 bước:** `Bước 1: Số liệu trang trại` (chỉ xem + nút `Sửa`) → `Bước 2: Định mức & đơn giá` (4 nhóm thu gọn/mở ra, ô ghi rõ đơn vị, tạm tính `1 béc/cây`, `1 m ống nhỏ / 1 m hàng`, `10 m ống chính / 100 m ống nhỏ`) → `Bước 3: Kết quả` (1 bảng duy nhất: **`Cần mua` / `Theo khu` / `Theo cây`**, công thức & Thử tính nhanh đưa vào nút **`Xem cách tính`**).
- **Trình bày & sửa backend nhỏ ([app.py](app.py)):** Giữ tự đổi Sáng/Tối theo giờ `06:00–18:00`, chữ `≥ 14px`, 1 màu chính xanh ngọc (`#0f766e` / `#14b8a6`), cam cho cảnh báo, đỏ cho lỗ, số tiền căn phải, bấm dòng mở chi tiết (Bottom Sheet trên điện thoại). Tách chọn **`Cà phê (chung cả 3 khu)`** và **3 khu cà phê** khi xuất dùng vật tư — sửa `app.py` để `target_type='PLOT'` cộng đúng vào chi phí **`COFFEE`** thay vì `WHOLE_FARM`.

---

## [v6.11.2] - 2026-12-28 (`2027_01`)
### Bố Trí Trụ Tiêu Xen Canh Chính Giữa 2 Hàng Cà Phê (Quincunx)
- **Điều chỉnh thuật toán xếp trụ tiêu ([farm3d.js](static/js/farm3d.js)):** Tính lưới cây cà phê **trước** (giữ nguyên **100%** các hàng cà, không xóa/bỏ gốc cà quanh trụ tiêu), gom các hàng cà phê thực tế thành từng khe giữa 2 hàng liền kề, rồi đặt trụ tiêu tại **chính giữa khe 2 hàng cà phê & so le giữa 2 gốc cà liền kề** (kiểu xen canh *quincunx*).
- **Tối ưu tỉ lệ trụ tiêu:** Thu gọn nhẹ bán kính tán trụ tiêu 3D (`0.76–0.92m`) & chấm đỏ 2.5D để nhìn rõ cả 2 hàng cà phê nằm gọn hai bên mỗi trụ tiêu; expose `pepperLayoutMode: "INTERCROP_BETWEEN_ROWS"`.

---

## [v6.11.1] - 2026-12-28 (`2027_01`)
### Hiển Thị Đầy Đủ Cây Tiêu (`pepper_count`) Từ `plot_rows` Lên Bản Đồ 3D/2.5D
- **Khắc phục lỗi thêm cây tiêu nhưng bản đồ chưa thể hiện ([farm3d.js](static/js/farm3d.js)):** Bổ sung `computePepperPositionsForPlot()` và `buildPlotPepperTrees3D()` đọc trực tiếp `plot.plot_rows` (`pepper_count > 0`), dựng trụ tiêu cao `4.3m` có giàn lá xanh, 6 chùm tiêu đỏ nổi bật và vòng tròn đỏ định vị dưới gốc tại đúng từng hàng (`LOT-CF-NHO`: `5` trụ tiêu ở hàng 1–5; `LOT-CF-GIA`: `6` trụ tiêu ở hàng 3, 7, 11 → tổng `11` trụ khớp KPI).
- **Tránh che khuất & hỗ trợ đa chế độ:** Tự động tránh lối đi, Ao 1/Ao 2, Nhà kho, Cổng và cây đặc biệt; tránh cây cà phê đè lên trụ tiêu; vẽ đồng bộ cả trên bản đồ **2.5D Fallback**; bấm vào trụ tiêu mở thẳng drawer khu cà; hiển thị thêm `🌶️ N tiêu` trên nhãn từng khu và expose `pepperInstancesCount` / `pepperByPlot` trong `window.__FARM3D_STATE__`.

---

## [v6.11.0] - 2026-12-28 (`2027_01`)
### Diện Tích Ao Thực Tế (159 m²), Tách Mua Vào ↔ Xuất Sử Dụng (Bình Quân Gia Quyền) & Báo Hỏng / Sửa Chữa TSCĐ
- **Diện tích ao thực tế ([seed_data.py](seed_data.py), [farm3d.js](static/js/farm3d.js), [index.html](static/index.html)):** **`Ao 1`: `7 m × 12 m = 84 m²`**, **`Ao 2`: `5 m × 15 m = 75 m²`**, **Tổng: `159 m²`** (hiển thị trên nhãn 3D/2.5D, thẻ KPI 1 và danh sách chọn Ao khi xuất vật tư).
- **Tách Mua vào ↔ Xuất sử dụng ([accounting_engine.py](accounting_engine.py), [app.py](app.py), [app.js](static/js/app.js)):**
  - 2 bảng mới `material_purchases` (chỉ tăng tồn kho, chưa tính chi phí) & `material_issues` (tính chi phí theo **đơn giá bình quân gia quyền**, chặn xuất vượt tồn tại ngày xuất `HTTP 400`).
  - Sổ **Nhập – Xuất – Tồn** theo **tháng** & **năm** cho từng vật tư (`Tồn đầu | Mua vào | Xuất dùng | Tồn cuối` — cả Số lượng & Giá trị), tự động chuyển tồn cuối sang tồn đầu tháng sau/năm sau.
  - Chuyển đổi **Phương án B** không phá dữ liệu: **giữ nguyên `2` bản ghi `expenses` cũ** (`migrated_to_inventory = 1`, không tính trùng), đưa `thuốc trừ sâu` (`100 chai = 20.000.000 ₫`) & `phân bón` (`1.000 kg = 10.000.000 ₫`) vào tồn kho (`30.000.000 ₫`).
- **Khấu hao TSCĐ: Báo hỏng & Sửa chữa dùng tiếp ([accounting_engine.py](accounting_engine.py), [app.py](app.py)):**
  - Bảng mới `asset_events` (`DAMAGE` / `REPAIR`), cột `SL (Dùng/Gốc)` và bảng **Lịch Sử Báo Hỏng & Sửa Chữa TSCĐ**.
  - **Báo hỏng:** GTCL = Nguyên giá − Khấu hao đã trích; nếu `Thu hồi < GTCL` → Lỗ 1 lần vào chi phí tháng hỏng; nếu `Thu hồi > GTCL` → ghi vào **`Thu nhập khác`**; **ngừng trích khấu hao phần hỏng từ tháng sau**, phần còn lại tiếp tục khấu hao bình thường.
  - **Sửa chữa dùng tiếp:** ghi tiền sửa vào chi phí tháng sửa, vẫn khấu hao như cũ.
- **Kiểm thử:** `tests/test_core.py` đạt **`12/12 PASS` (`3,98s`)** — gồm kiểm chứng chính xác ví dụ **`100 kg × 15.000 ₫/kg → xuất 60 kg → CP 900.000 ₫, tồn 40 kg (600.000 ₫) chuyển sang T2 & 2028`**; `self_audit.py` đạt **`100,0/100`**.

---

## [v6.10.2] - 2026-12-25 (`2027_01`)
### Đóng Toàn Bộ Hạng Mục Kỹ Thuật Sau Kiểm Tra Trước Phát Hành (Pre-Release Gate)
- **Quét lỗ hổng thư viện (`R-01`):** Chạy **`pip-audit -r requirements.txt`** → **`No known vulnerabilities found`**.
- **An toàn XSS (`R-02`, `R-08`):** Bọc nốt `escapeHtml()` ở `app.js:249, 420, 929, 1822` (sạch toàn bộ các điểm `innerHTML`).
- **Diễn tập khôi phục toàn diện (`R-03`):** Mở rộng [scripts/backup_and_restore_drill.py](scripts/backup_and_restore_drill.py) kiểm tra đầy đủ **`10` bảng dữ liệu + `PRAGMA foreign_key_check = 0`** (`passed: true`).
- **Đồng bộ & đóng gói (`R-04`, `R-06`):** Đồng bộ an toàn `data/farm_management.db` từ Turso Cloud (tự lưu `backups/local_before_pull_*.db`), tái đóng gói ZIP sạch **`v6.10.2`**, đồng bộ `APP_VERSION = "6.10.2"` và gắn tag **`v6.10.2-stable`**.
- **Tài liệu vận hành (`R-07`):** Bổ sung hướng dẫn Khóa sổ kỳ / Thùng rác / Xuất Excel CSV / `cai_tu_dong_sao_luu.bat` và **Runbook khôi phục sự cố 1 trang** vào [README.md](README.md).

---

## [v6.10.1] - 2026-12-25 (`2027_01`)
### Tự Động Sao Lưu Turso Cloud Về Máy Tính Sau Mỗi Thay Đổi Dữ Liệu
- **Watcher chạy ngầm thông minh ([scripts/auto_backup_watcher.py](scripts/auto_backup_watcher.py)):** Theo dõi dấu vân tay siêu nhẹ trên Turso Cloud mỗi `60` giây (bắt trọn cả thay đổi từ **điện thoại / Render Cloud** lẫn máy tính). Khi có bất kỳ thay đổi mới nào, tự kéo bản sao lưu SQLite vào `backups/turso_backup_YYYYMMDD_HHMMSS.db` + `backups/latest_turso_backup.db`, kiểm tra `PRAGMA integrity_check = ok`, tự dọn giữ `30` bản mới nhất.
- **Kích hoạt tức thì khi sửa trên máy tính ([app.py](app.py)):** Debounce `6s` chạy ngầm sau mỗi lệnh `POST/PUT/PATCH/DELETE` thành công trên `127.0.0.1:8686` (không chạy trên container Render).
- **Khởi động ngầm cùng Windows ([cai_tu_dong_sao_luu.bat](cai_tu_dong_sao_luu.bat), [scripts/run_watcher_hidden.vbs](scripts/run_watcher_hidden.vbs)):** Đã đăng ký lịch Task Scheduler **`TrangTraiTP_AutoBackup`** (chạy ẩn không hiện cửa sổ CMD đen).

---

## [v6.10.0] - 2026-12-25 (`2027_01`)
### Hoàn Thiện Đợt P1/P2: Chống Ghi Đè Đồng Thời, Xuất Excel/CSV, So Sánh Nhiều Vụ, CSP & Tối Ưu Mobile
- **Chống ghi đè đồng thời (`H-04`):** Bổ sung cột `updated_at` trên `expenses`, `harvests`, `plots`, `plot_rows` và kiểm tra `expected_updated_at` khi `PUT` (trả `HTTP 409 Conflict` nếu thiết bị khác vừa sửa trước).
- **Xuất báo cáo & Bỏ cứng năm `2027` (`M-08`):** Thêm **`GET /api/export/csv?kind=expenses|harvests|pnl`** (UTF-8 BOM mở chuẩn Excel tiếng Việt) + 3 nút **`⬇ Excel/CSV`**; `todayIn2027()` lấy động theo mùa vụ đang chọn hoặc năm hiện tại.
- **Báo cáo hỗ trợ ra quyết định (`M-03`):** Thêm **`GET /api/analytics/multi-season`** + bảng **`📆 So Sánh Nhiều Mùa Vụ (2027–2029)`** và khối **`🧮 Đối Chiếu Thực Chi vs Dự Trù`**.
- **Bảo mật & Vận hành (`M-04`, `M-05`, `H-08`):** Bổ sung header **`Content-Security-Policy`**, cảnh báo **`LOCAL_STALE`** trong [mcp_farm_server.py](mcp_farm_server.py) khi `.env` dùng Turso Cloud, và tối ưu [keep-alive.yml](.github/workflows/keep-alive.yml) sang chu kỳ `14` phút.
- **Giao diện Mobile `390×844` (`M-02`):** Thu gọn nút `🌙 Tối` (`64×38 px`), cho thẻ thứ 5 (`Cau`) trải đều 2 cột (`363 px`), tiêu đề bảng 1 dòng (`white-space: nowrap`), nâng nút chạm (`✏️`/`✕`/`⬇ Excel/CSV`/footer modal) lên `38–42 px`, và đồng bộ động nhãn `#sidebar-version-label` từ `state.data.version`.
- **Kiểm thử:** [tests/test_core.py](tests/test_core.py) đạt **`9/9 PASS` (`2,40s`)**; `self_audit.py` đạt **`100,0/100`**; `0` lỗi CSP/JS/HTTP.

---

## [v6.9.0] - 2026-12-25 (`2027_01`)
### Xử Lý Trọn Bộ P0 & Cải Tiến Hiệu Năng P1 Sau Kiểm Toán Toàn Diện
- **Bảo mật (S-01, H-01, H-05, H-07):**
  - Chống dò mã PIN (`brute-force`): khóa tạm 10 phút sau 5 lần sai/IP (`HTTP 429` + `Retry-After`).
  - Nhận diện proxy HTTPS (`X-Forwarded-Proto` / `COOKIE_SECURE=true` trên `render.yaml`) để gắn cờ `Secure` cho cookie phiên và thêm header **`Strict-Transport-Security`**.
  - Giới hạn chỉ **`ADMIN`** xem `/api/audit-logs`, `/api/security/status`, khóa/mở khóa kỳ, xóa vĩnh viễn Thùng rác & tải bản sao lưu mã hóa.
  - Bọc `escapeHtml()` các vị trí còn sót trong [app.js](static/js/app.js); thay `prompt()` lộ mật khẩu bằng modal `#modal-enc-backup` có `<input type="password">` + nút `👁`.
- **An toàn & Kiểm soát dữ liệu (S-02, S-03, H-06, H-09, L-02):**
  - **Xác nhận trước khi xóa + Xóa mềm (`deleted_at`) + Thùng rác khôi phục** cho Chi phí, Thu hoạch, Nhật ký, Hàng cây (`GET/POST/DELETE /api/trash`); lưu `before_json`/`after_json` trong `audit_log`.
  - **Khóa sổ kỳ / mùa vụ (`closed_periods`)** chặn thêm/sửa/xóa (`HTTP 423`) và **tự tạo snapshot `pre_restore_*`** trước khi `restore`.
  - **Sao lưu mã hóa `.tpbak.enc`** được lưu bền vững trong `snapshot_blobs` và tải về trực tiếp qua trình duyệt.
  - **Ràng buộc biên:** chặn tồn kho âm (`SupplyRestock`), chặn xóa danh mục đang dùng (`HTTP 409`), reset `plots` về `0` khi xóa hàng cuối, chặn `total_amount_vnd` âm/`NaN`, kiểm tra dấu `|` trong `decrypt_payload_bytes`.
- **Hiệu năng & Báo cáo chính xác (H-02, H-03, L-01, L-03):**
  - [turso_db.py](turso_db.py): HTTP Keep-Alive (`http.client`), retry 1 lần khi mất kết nối tạm, nhận diện CTE ghi và **`batch_select()`** gộp truy vấn.
  - Tách `CHANGELOG.md`/`AGENTS.md` khỏi `/api/bootstrap` sang **`GET /api/docs`** → `/api/bootstrap` nhanh gấp **11,1×** (`7.495 ms → 675 ms`), nhẹ hơn **69,4%** (`134,8 KB → 41,2 KB`).
  - Chia khấu hao `/12` khi lọc theo tháng (`month != ALL`), thêm **`target_scope`** cho `care_logs`, dùng hằng **`APP_VERSION = "6.9.0"`**, loại `backups/` khỏi ZIP di động.
- **Kiểm thử tự động ([tests/test_core.py](tests/test_core.py)):** 8 kịch bản trên SQLite tạm (không chạm dữ liệu thật) — **`8/8 OK`**; `self_audit.py` đạt **`100.0/100 (XUẤT SẮC)`**.

---

## [v6.8.1] - 2026-12-24 (`2027_01`)
### Sửa Lỗi Không Cuộn Được Tới Nút `Lưu Thay Đổi` Trên Điện Thoại (iOS / Android)
- **Nguyên nhân gốc ([styles.css](static/css/styles.css)):** Thẻ `<form>` nằm trực tiếp trong `.modal-card` thiếu `display: flex; flex-direction: column; min-height: 0; overflow: hidden;` khiến phần nút **`Hủy` / `Lưu Thay Đổi`** bị đẩy xuống ngoài vùng `max-height` và bị cắt mất trên điện thoại.
- **Giải pháp:**
  - Ghim cố định `.modal-header` & `.modal-footer` (`flex-shrink: 0`), cho `.modal-body` cuộn mượt (`-webkit-overflow-scrolling: touch; overscroll-behavior: contain; min-height: 0`).
  - Dùng `88dvh` + `safe-area-inset-bottom` chuẩn cho iPhone Safari/Zalo WebView.
  - Chuyển dòng 4 ô (`Số lượng | Đơn vị | Đơn giá | Đơn giá theo`) thành **2 cột rộng rãi** trên màn hình `≤ 900px` (hiển thị trọn **`₫/chai`**, không bị cắt `đ/ch`).
- **Tự động cập nhật lên Cloud:** Đẩy commit lên `origin/master` để **Render Free** tự deploy lên `https://trang-trai-tp.onrender.com`.

---

## [v6.8.0] - 2026-12-24 (`2027_01`)
### Sẵn Sàng Chạy Cloud 24/7 Miễn Phí (Render Free + Turso SQLite Cloud) & Sao Lưu Kép Chống Mất Dữ Liệu
- **Bộ kết nối kép [turso_db.py](turso_db.py) (Hrana HTTP v2, thuần Python stdlib):** Tự chuyển sang **Turso Cloud SQLite** khi đặt `TURSO_DATABASE_URL` + `TURSO_AUTH_TOKEN`, hoặc giữ nguyên **`data/farm_management.db`** trên máy cá nhân khi để trống. Không cần cài trình biên dịch C trên Render Free.
- **Bảo vệ bản sao lưu trên ổ đĩa tạm của Render Free ([app.py](app.py)):** Bổ sung bảng **`snapshot_blobs`** lưu trực tiếp nội dung JSON của mỗi bản sao lưu ngay trong SQLite/Turso — khôi phục và tải xuống vẫn hoạt động 100% kể cả sau khi Render Free khởi động lại.
- **Cấu hình triển khai 1 chạm:** Thêm [render.yaml](render.yaml), [Dockerfile](Dockerfile), [.dockerignore](.dockerignore), cập nhật [.env.example](.env.example), [.gitignore](.gitignore) (`backups/`), và viết [HUONG_DAN_DEPLOY_FREE.md](HUONG_DAN_DEPLOY_FREE.md) (3 bước ~5 phút).
- **Script đồng bộ & sao lưu hai chiều ([scripts/sync_db_to_turso.py](scripts/sync_db_to_turso.py)):** `--push` đẩy toàn bộ dữ liệu thật + 12 snapshot JSON lên Turso Cloud (đối chiếu từng bảng 100%); `--pull` kéo bản sao lưu an toàn từ Cloud về `backups/` không ghi đè dữ liệu máy.
- **Đã kiểm thử:** Mock Turso HTTP server (`execute`/`executemany`/`executescript`/`Row`/`NULL`/`float`/`blob`/`commit`/`rollback`), real DB push test (khớp 100% toàn bộ 14 bảng), **`self_audit.py` đạt `100.0/100 (XUẤT SẮC)`**, restore drill **`passed: true`**.

---

## [v6.7.0] - 2026-12-24 (`2027_01`)
### Hoàn Thiện 4 Trụ Cột: Dual-MCP, Tự Kiểm Thử & Chấm Điểm, Sao Lưu Ngoài/Khôi Phục Thử, RBAC & Mã Hóa
1. **Dùng CẢ HAI MCP ([mcp_farm_server.py](mcp_farm_server.py), [.mcp_config_snippet.json](.mcp_config_snippet.json)):** MCP Server riêng **`tp-farm-mcp`** (CHỈ ĐỌC SQLite `mode=ro`, tương thích `mcp 1.x & 2.x`, chặn đọc `security.json`/`.env`/`*.enc`) dùng song song với **`kd-web-mcp`**. Đã ghi bắt buộc vào [AGENTS.md](AGENTS.md) và [.cursorrules](.cursorrules).
2. **Quản lý Phiên bản, Sao lưu Nơi Khác & Diễn tập Khôi phục:**
   - Thêm [scripts/backup_and_restore_drill.py](scripts/backup_and_restore_drill.py), [sao_luu_ngoai.bat](sao_luu_ngoai.bat) (sao lưu sang ổ khác / OneDrive / Google Drive, giữ cả bản mới nhất & ổn định) và [dien_tap_khoi_phuc.bat](dien_tap_khoi_phuc.bat) (khôi phục thử vào SQLite tạm, **`passed: true`**).
   - Gắn Git tag ổn định **`v6.7.0-stable`**.
3. **AI Tự Kiểm Tra & Chấm Điểm ([scripts/self_audit.py](scripts/self_audit.py)):** Kiểm thử → chấm điểm 5 tiêu chí (`0–100`) → chỉ rõ vị trí lỗi → sửa → kiểm thử lại (**đạt `100.0/100 XUẤT SẮC`**).
4. **Bảo Mật Dữ Liệu ([app.py](app.py), [.env.example](.env.example), [data/security.json.example](data/security.json.example)):**
   - Phân quyền **RBAC 3 vai trò** (`ADMIN` / `EDITOR` / `VIEWER`), hỗ trợ `role_hashes` PBKDF2-SHA256.
   - Bảng **`audit_log`** ghi tự động mọi thao tác `POST/PUT/DELETE`, đăng nhập & các lệnh bị chặn `403`, hiển thị trực tiếp trong tab Phiên bản (`#tab-snapshots`).
   - Hỗ trợ **HTTPS/TLS** (`TP_SSL_CERTFILE`/`TP_SSL_KEYFILE`) và **sao lưu mã hóa Fernet + PBKDF2-SHA256** (`POST /api/snapshots/encrypted` + nút **`🔐 Sao lưu mã hóa`**).
   - **AI chỉ đọc theo mặc định:** header `X-TP-AI-Mode: read-only` chặn mọi thao tác ghi/xóa (`HTTP 403`).
- **Vá đóng gói di động:** Thêm `cryptography>=42.0.0` vào [requirements.txt](requirements.txt) (để nút **`🔐 Sao lưu mã hóa`** chạy sẵn trên máy mới) và chặn đóng gói nhầm `.env`, `security.json`, `*.key`, `*.pem`, `*.enc` trong [dong_goi_chuyen_may.bat](dong_goi_chuyen_may.bat).

---

## [v6.6.2] - 2026-12-24 (`2027_01`)
### Xử Lý Trọn Bộ 10 Điểm Kiểm Toán Toàn Hệ Thống (Desktop `1440×900` & Mobile `390×844`)
- **KPI & Sổ Thu Hoạch ([app.py](app.py), [app.js](static/js/app.js)):** Bổ sung `coffee_fresh_tons` / `pepper_fresh_tons` để KPI hiển thị chính xác **`CF 16t tươi • Tiêu 0t • SR 0t`**; sửa lỗi lặp chữ **`Tươi Tươi`** ở cột `Quy cách`.
- **Nhãn 3D không chồng đè ([farm3d.js](static/js/farm3d.js)):** Nâng thuật toán né va chạm 2D (thử dịch cả dọc & ngang 6 bước) — đạt **`0` cặp nhãn đè / `18` nhãn** trên `1440×900`.
- **Khớp dự trù `0 ₫` ([app.js](static/js/app.js)):** Đồng nhất tính số thực `BVTV + Công` (`35.702.800 ₫`) giữa Bảng 1, Bảng 2 và `#est-mini-ops` → tổng **`227.474.050 ₫` khớp tuyệt đối `0 ₫` chênh lệch** *(vẫn ghi chú `~101 công` gợi ý mua thực tế)*.
- **Tinh gọn giao diện ([index.html](static/index.html), [styles.css](static/css/styles.css)):**
  - Bảng **Chi phí mua vào** vừa khít `935 px` (không cuộn ngang ở `1440×900`).
  - **5 thẻ Thu hoạch theo loại cây** xếp gọn trên **1 hàng cân đối** (`repeat(5, minmax(0, 1fr))`).
  - Thêm nút **`📊 Ẩn / Hiện thẻ thống kê nhanh`** trên **Mobile `390×844`** để thấy trọn bản đồ 3D & la bàn `#hud-compass` ngay trong màn hình đầu (`641–738 px ≤ 844 px`).
- **Bảo mật, đồng bộ & sao lưu:** Bọc `escapeHtml()` các trường template còn sót, đồng bộ **`v6.6.2`** trên [app.py](app.py), [index.html](static/index.html), [app.js](static/js/app.js), [launch_app.ps1](launch_app.ps1), [README.md](README.md), và chốt Snapshot JSON mới nhất **`v6.6.2.10_2026-12-24_132933.json`** (`11` bản lưu).

---

## [v6.6.1] - 2026-12-24 (`2027_01`)
### Nút Chọn `Loại cây / Phạm vi` & `Khu cà` Trên Cả 4 Thẻ Dự Trù Chi Phí
- **2 dropdown chọn `Loại cây / Phạm vi` & `Khu cà` ngay dưới tiêu đề từng thẻ** trong `⚙️ Định Mức & Đơn Giá Dự Kiến` ([index.html](static/index.html), [styles.css](static/css/styles.css), [app.js](static/js/app.js)):
  - Đồng bộ trực tiếp với Danh mục Doanh thu (`☕ Cà phê`, `🌶️ Hồ tiêu`, `🌳 Sầu riêng`, `🍊 Cam / Ổi / Khác`, `🌴 Cau`, `🌐 Dùng chung toàn trang trại`) và danh sách Khu cà (`Tất cả khu cà`, `CF-GIA`, `CF-NHO`, `CF-TRUNG`).
  - Mỗi thẻ hiển thị **dòng tạm tính live riêng** theo đúng `Loại cây × Khu cà` vừa chọn (`#est-mini-irr`, `#est-mini-coffee`, `#est-mini-other`, `#est-mini-ops`).
  - Bấm **`+ Ghi chi`** từ Bảng Tổng Hợp tự động điền sẵn cả **Loại cây / Phạm vi** lẫn **Khu cà** từ thẻ tương ứng.
- **Lưu bền vững vào SQLite ([app.py](app.py)):** Bổ sung 8 khóa `irr_scope/plot`, `coffee_fert_scope/plot`, `other_fert_scope/plot`, `ops_scope/plot` trong `GET/PUT /api/estimation-norms`.
- **Thêm thanh lọc `#est-filter-crop` (`Tất cả loại cây`)** ngay cạnh `#est-filter-plot` ở đầu tab **`🧮 Dự trù vật tư`** (đã sửa ưu tiên lọc đúng `cropKey` tránh lẫn dòng khác).

---

## [v6.6.0] - 2026-12-24 (`2027_01`)
### 195 Biểu Tượng (Icon) Theo 7 Chủ Đề & Dự Trù Vật Tư Chi Tiết Theo Khu / Loại Cây / Tổng Hợp (Đơn Vị `g`/`kg`)
- **Bộ chọn icon mở rộng ([index.html](static/index.html), [styles.css](static/css/styles.css), [app.js](static/js/app.js)):** Mở rộng từ 48 lên **195 icon duy nhất** chia **7 chủ đề** (`💧 Nước & Tưới`, `⚡ Điện & Xăng`, `🧪 Phân & Thuốc`, `☕ Cây & Trái`, `👷 Công & Máy`, `💰 Tài chính`, `⚖️ Đơn vị`), kèm **ô tìm kiếm thông minh giữ dấu tiếng Việt** (gõ `ống` chỉ ra icon ống/tưới, không khớp nhầm `công`/`nông`) và **8 nút lọc chủ đề**.
- **Nâng cấp tab `🧮 Dự trù vật tư` ([app.py](app.py), [index.html](static/index.html), [styles.css](static/css/styles.css), [app.js](static/js/app.js)):**
  - Thêm khối **`🔒 Số Liệu Cố Định Trang Trại`** (chỉ đọc, đồng bộ trực tiếp từ CSDL `plots` + `plot_rows`: diện tích, số hàng & hướng, khoảng cách cố định, chiều dài hàng ước tính **`7.977 m`**, số cây từng loại).
  - Thêm định mức trực quan: **béc/cây** (`100 cây → 100 béc`), **ống nhỏ/m hàng** (`100m hàng → 100m ống nhỏ`), **ống chính to/100m ống nhỏ** (`100m ống nhỏ → 10m ống to`), **dự phòng uốn lượn %** và **máy tính nhẩm nhanh (`⚡ Thử tính nhanh`)**.
  - Tách riêng liều lượng phân bón kèm **bộ chọn đơn vị `g` hoặc `kg` / cây** cho từng loại cây (**☕ Cà phê** [NPK, Hữu cơ, Kali, Vôi], **🌶️ Hồ tiêu**, **🌳 Sầu riêng**, **🌴 Cau**, **🍊 Cam/Ổi/Khác**) — tự động quy đổi **`g ↔ kg ↔ tấn ↔ bao 50kg`** *(VD: `5 g/cây × 100 cây = 500 g (0,5 kg)`)* và lưu bền vững qua `PUT /api/estimation-norms` (tương thích ngược với khóa cũ).
  - Hiển thị **3 bảng phân tách rõ ràng** kèm thanh chuyển chế độ xem (`📑 Hiện tất cả 3 bảng`, `📦 Tổng hợp cần mua`, `🗺️ Dự trù theo từng khu`, `🌱 Dự trù theo loại cây`), ưu tiên khớp danh mục **`💧 Ống tưới tiêu`** khi bấm **`+ Ghi chi`** (nút gọn 1 dòng, Bảng 2 hiện đủ 11 cột không bị cắt mép ở `1440×900`).

---

## [v6.5.0] - 2026-12-24 (`2027_01`)
### Dấu Chấm Phân Cách Hàng Nghìn Trong Ô Nhập Tiền & Nút `✏️ Sửa` Chi Phí / Doanh Thu
- **Tự động chèn dấu chấm (`.`) ngay khi gõ tiền ([index.html](static/index.html), [app.js](static/js/app.js)):** Áp dụng trên toàn bộ ô nhập VNĐ (`Đơn giá`, `Tổng thành tiền`, `Thanh lý`, `Đơn giá bán thu hoạch`, `Chi phí nhân công nhật ký`, `Đơn giá vật tư kho` và 10 ô đơn giá trong `🧮 Dự trù vật tư`), hiển thị rõ **`200.000`**, **`20.000.000`**, **`1.500.000`** và giữ đúng vị trí con trỏ khi gõ.
- **Nút **`✏️` Sửa** cho Chi phí, Khấu hao TSCĐ & Doanh thu ([app.py](app.py), [app.js](static/js/app.js)):**
  - Bổ sung API **`PUT /api/expenses/{id}`** và **`PUT /api/harvests/{id}`** (hỗ trợ sửa lại loại chi phí, đơn vị giá, khấu hao, sản lượng, đơn giá, ghi chú...).
  - Thêm nút **`✏️`** màu vàng ngay cạnh **`✕`** ở cả 3 bảng: **`Bảng Chi Phí Mua Vào & Đầu Tư`**, **`🔄 Bảng Khấu Hao TSCĐ`**, và **`Chi Tiết Sổ Thu Hoạch`** — bấm vào mở lại form đã điền sẵn số có dấu chấm để sửa và bấm **`Lưu Thay Đổi`**.

---

## [v6.4.2] - 2026-12-24 (`2027_01`)
### Quy Đổi Đơn Vị Đơn Giá (`₫/kg`, `₫/yến`, `₫/tạ`, `₫/tấn`) Trong Form Nhập Chi Phí
- **Nguyên nhân:** Form **`💸 Nhập chi phí mua vào`** trước đó thiếu ô **`Đơn giá theo`**, dẫn đến khi chọn `1 tấn` và nhập `100.000` hệ thống nhân thẳng `1 × 100.000 = 100.000 ₫` mà không phân biệt được **`₫/tấn`** hay **`₫/kg`**.
- **Giải pháp ([app.py](app.py), [index.html](static/index.html), [app.js](static/js/app.js)):**
  - Thêm cột `price_unit` vào bảng `expenses` *(không phá dữ liệu, đồng bộ Snapshot Backup/Restore)*.
  - Bổ sung ô **`Đơn giá theo`** (`₫/kg`, `₫/yến`, `₫/tạ`, `₫/tấn`), quy đổi chính xác ở cả frontend lẫn backend (`1 tấn × 100.000 ₫/kg = 100.000.000 ₫`).
  - Thêm hộp công thức trực tiếp **`#exp-calc-preview`** kèm nút gợi ý 1 chạm **`Đổi sang ₫/kg → ...`** nếu chọn `tấn/tạ/yến` nhưng đơn giá quá thấp so với `kg`.
  - Bảng **`Bảng Chi Phí Mua Vào & Đầu Tư`** hiển thị rõ đơn vị của đơn giá (`1 tấn × 100.000 ₫/tấn` hoặc `1 tấn × 100.000 ₫/kg`).

---

## [v6.4.1] - 2026-12-24 (`2027_01`)
### Đánh Bóng Giao Diện & Đồng Bộ Toàn Diện Sau Kiểm Toán
- **Khớp danh mục thông minh khi bấm `+ Ghi chi` từ `🧮 Dự trù vật tư` ([app.js](static/js/app.js)):** Tự dò theo từ khóa tiếng Việt (ống tưới/béc → **`💧 Nước`**, thuốc BVTV → **`🧪 Thuốc trừ sâu`**, phân → **`🌱 Phân bón`**, nhân công → **`👷 Thuê nhân công`**).
- **Giữ trọn 1 dòng ở `1440×900` kể cả khi có thanh cuộn dọc ([styles.css](static/css/styles.css)):** Toàn bộ **10 nút `.hud-toolbar`** (không cắt **`🏷️ Nhãn lô`**) và **6 nút `#floating-quick-bar`** luôn nằm gọn trên 1 hàng.
- **Thuật toán tách chồng đè & kẹp biên nhãn 3D ([farm3d.js](static/js/farm3d.js)):** Tự động tránh va chạm và giữ nhãn nằm trong khung nhìn — bản đồ trên **Mobile `390×844`** sạch gọn, không đè nhau hay tràn biên.
- **Đồng bộ phiên bản `v6.4.1`**, chốt bản sao lưu `v6.4.1.9_2026-12-24_085513.json` (`10` bản lưu) và dọn thư mục `exports/` chỉ giữ 1 gói ZIP mới nhất.

---

## [v6.4.0] - 2026-12-24 (`2027_01`)
### Tính Khấu Hao Đường Thẳng Nhiều Năm Cho Vật Tư / Tài Sản Cố Định (Ống Nước, Béc, Máy Bơm...)
- **Mở rộng SQLite `expenses` & API ([app.py](app.py)):** Bổ sung 4 cột không phá dữ liệu (`is_fixed_asset`, `useful_life_years`, `salvage_value_vnd`, `depreciation_start_year`), đồng bộ **Snapshot Backup/Restore** tương thích ngược.
- **Tự động phân bổ khấu hao xuyên mùa vụ khi tính `Lãi / Lỗ`:**
  - `Lãi / Lỗ Ròng = Doanh thu − (Chi phí thường xuyên + Khấu hao phân bổ vụ này + Nhật ký)`.
  - Tách bạch minh bạch giữa **Thực chi tiền mặt** (năm mua) và **Chi phí phân bổ hàng năm** (đã kiểm thử xuyên vụ `2027 → 2028 → 2029` với ống tưới `30tr / 5 năm = 6tr/năm`, giá trị còn lại giảm dần `24tr → 18tr → 12tr`).
- **Giao diện trực quan ([index.html](static/index.html), [styles.css](static/css/styles.css), [app.js](static/js/app.js)):**
  - Hộp chọn **`🔄 Vật tư cố định dùng nhiều năm (tính khấu hao)`** ngay trong form **`💸 Nhập chi phí mua vào`** kèm nút chọn nhanh **`3 năm`**, **`5 năm (Dây PE / Béc)`**, **`7 năm (Máy bơm)`**, **`10 năm (Ống PVC/HDPE)`** và dòng tính thử **`₫/năm`** trực tiếp.
  - Bấm **`+ Ghi chi`** từ tab **`🧮 Dự trù vật tư`** với **dây ống nhánh PE (5 năm)**, **béc phun (5 năm)** hoặc **ống chính PVC/HDPE (10 năm)** sẽ **tự động tick chọn khấu hao**.
  - Thêm thẻ KPI **`Khấu hao TSCĐ vụ`**, **`🔄 Bảng Khấu Hao Vật Tư & Tài Sản Cố Định`** ngay dưới bảng Chi phí mua vào, nhãn `🔄 Khấu hao X năm` trên từng dòng và chi tiết tách rõ `CP thường xuyên / Khấu hao TSCĐ / Nhật ký` trong bảng **`Thu Hoạch & Lãi/Lỗ`**.

---

## [v6.3.0] - 2026-12-24 (`2027_01`)
### Khoảng Cách Cây (Hàng Dọc / Ngang) & Tab `🧮 Dự Trù Vật Tư` Trong Menu `Chi Phí`
- **Quản lý khoảng cách hàng & cây ([app.py](app.py), [seed_data.py](seed_data.py), [index.html](static/index.html), [app.js](static/js/app.js)):**
  - Bổ sung cột `row_spacing_m` & `tree_spacing_m` vào bảng SQLite `plots` *(nâng cấp không phá dữ liệu, bảo toàn 100% `6` cây ghim, `23` danh mục, `9` bản sao lưu)* và đồng bộ sao lưu/khôi phục Snapshot.
  - Hiển thị ngay **`📏 Khoảng cách (Hàng ngang/dọc)`** và **`Mật độ lý thuyết (~cây/ha)`** trong **Drawer chi tiết khu đất**, tab **`Khu Cà & Hàng Cây`**, và chỉnh sửa trực tiếp trong **`✏️ Sửa khu đất`** kèm xem trước mật độ live.
- **Tab mới `🧮 Dự trù vật tư` trong menu `Chi phí` ([index.html](static/index.html), [styles.css](static/css/styles.css), [app.js](static/js/app.js), [app.py](app.py)):**
  - Tự tính live theo số cây thực tế (`plot_rows`) & khoảng cách từng khu: **dây ống nhánh PE (`m` & số cuộn)**, **ống chính PVC/HDPE (`m` & ống 4m)**, **béc phun + khởi thủy/bịt cuối**, **phân bón (`kg`, `tấn`, `bao 50kg`)** tách riêng NPK, Hữu cơ vi sinh, Kali, Vôi bột, Phân cây xen, **thuốc BVTV (`lít`)** và **công lao động**.
  - Lưu định mức & đơn giá dự kiến vào SQLite qua API **`GET/PUT /api/estimation-norms`** (tự đi kèm Snapshot & file ZIP chuyển máy).
  - Nút **`+ Ghi chi`** trên từng dòng dự trù tự mở form **`💸 Nhập chi phí mua vào`** và điền sẵn tên vật tư, số lượng, đơn vị, đơn giá và thành tiền.

---

## [v6.2.1] - 2026-12-23 (`2027_01`)
### Gia Cố Độ Bền & Đồng Bộ Đóng Gói Chuyển Máy Mới
- **Chống trùng mã ID khi lưu nhanh ([app.py](app.py)):** Bổ sung `make_unique_id(prefix)` (microsecond + hex ngẫu nhiên) cho chi phí (`EXP`), nhật ký (`LOG`), thu hoạch (`HARV`) và cảnh báo sâu bệnh (`PEST`).
- **Tự phục hồi WebGL & chống lỗi HTML/XSS ([farm3d.js](static/js/farm3d.js), [app.js](static/js/app.js)):** Bắt sự kiện `webglcontextlost` tự động chuyển sang bản đồ tương tác `2.5D Canvas` (tránh màn hình đen trên máy GPU yếu/điện thoại) và thêm `escapeHtml()` cho dữ liệu người dùng nhập trong `innerHTML`.
- **Đồng bộ phiên bản `v6.2.1` toàn bộ dự án:** Cập nhật `app.py` (`version="6.2.1"`), [index.html](static/index.html), [app.js](static/js/app.js), [launch_app.ps1](launch_app.ps1) (`?v=621`), [README.md](README.md) và [.cursorrules](.cursorrules).

---

## [v6.2.0] - 2026-12-23 (`2027_01`)
### Sửa 3 Lỗi Nghiêm Trọng Sau Kiểm Toán Toàn Hệ Thống (Backup / Restore / Responsive Mobile & Laptop)
- **Sửa lỗi `NameError` HTTP 500 khi bấm `💾 Lưu Backup` ([app.py](app.py)):** Khai báo truy vấn `custom_trees` và `categories` ngay trong `build_raw_dump(conn)`, bổ sung `custom_trees_count` & `categories_count` vào tóm tắt Snapshot, và nâng định dạng thẻ bản lưu lên `v6.2.{cnt}_...`.
- **Khôi phục đầy đủ & tương thích ngược ([app.py](app.py)):** `api_restore_snapshot()` giờ khôi phục trọn vẹn `categories`, `custom_trees` *(dự phòng `special_trees`)* và 4 cột mới của `harvests` (`product_state`, `quantity`, `unit`, `price_unit`) mà không làm mất dữ liệu khi khôi phục snapshot cũ. Đã vượt qua kiểm thử round-trip restore trên DB tạm (`6` cây ghim, `23` danh mục, bản ghi thu hoạch `tấn`/`Nhân`).
- **Sửa vỡ thanh `.hud-toolbar` trên Mobile `390×844` & cắt nút ở Laptop `1024×768` ([styles.css](static/css/styles.css)):** Gỡ bỏ `max-width: calc(100vw - var(--sidebar-width) - 36px)` và chuyển sang `width: fit-content; max-width: 100%` bên trong `.hud-top-left` (`left: 14px; right: 14px`).
  - Mobile `390×844`: tăng từ `90px` (cắt nút đầu) lên **`345px`** vuốt ngang mượt.
  - Laptop `1024×768`: tự xuống **2 dòng gọn gàng (`6 + 4`)** hiện đủ cả 10 nút.
  - Desktop `1440×900`: giữ nguyên **1 dòng duy nhất** không cắt chữ.
- **Bảo toàn dữ liệu mới nhất:** Đã tạo bản sao lưu thực tế `v6.2.8_2026-12-23_150657.json` (lưu đủ `3` khu, `66` hàng, **`6` cây ghim** gồm 4 cây bạn vừa thêm và **`23` danh mục**).

---

## [v6.1.0] - 2026-12-23 (`2027_01`)
### Lối Đi Ranh Tây Bắc, Phủ Kín Cà Phê Vùng Nối & Ghim Thêm Cây Tự Do Trên Bản Đồ 5D
- **Thêm tuyến lối đi ranh Tây Bắc (`PATH-NW-BORDER`, [seed_data.py](seed_data.py)):** Chạy thẳng theo 2 vạch đỏ từ `Ngã 3 Ao 1 (-24.5, -14.5)` dọc mép Tây `Ao 1` (khoảng hở bờ ao an toàn `4.67m`–`8.20m`) và dừng tại `(-56.5, -51.5)` ngay trước vùng ô chữ nhật xanh. Bổ sung nút rẽ thứ 3 **`↖️ Lên ranh Tây Bắc (đường mới)`** ngay trên thanh `#walk-junction-bar` tại Ngã 3 Ao 1.
- **Nối liền cây cà phê trong vùng chữ nhật xanh (không có lối đi, [seed_data.py](seed_data.py), [farm3d.js](static/js/farm3d.js)):** Khớp khít ranh `LOT-CF-TRUNG` và `LOT-CF-GIA` qua 3 đỉnh chung `[-79.5, -72.0]`, `[-61.5, -54.0]`, `[-49.5, -43.5]`, cập nhật trực tiếp vào SQLite (bảo toàn 100% danh mục/lịch sử), đồng thời nới biên trồng cây trong vùng nối (`0.6m`) để cà phê phủ đều liền mạch.
- **Tính năng `📍 Ghim cây` tự do trên bản đồ 5D ([app.py](app.py), [index.html](static/index.html), [farm3d.js](static/js/farm3d.js), [app.js](static/js/app.js)):**
  - Bảng SQLite `custom_trees` + API `GET / POST / DELETE /api/custom-trees` (tự động chuyển đổi `SP-ORANGE` & `SP-GUAVA` vào CSDL 1 lần duy nhất).
  - Nút **`📍 Ghim cây`** trên thanh HUD: bật chế độ chọn vị trí trên bản đồ 3D/2.5D, tự động lấy tọa độ `(X, Z, cao độ)`, chọn nhanh **10 loại cây** (`🍊 Cam`, `🥭 Xoài`, `🥑 Bơ`, `🌿 Mít`, `🌳 Sầu riêng`, `🍈 Ổi`, `☕ Cà phê`, `🌶️ Hồ tiêu`, `🌴 Cau`, `🌱 Khác`), hiển thị mô hình 3D riêng kèm vòng ghim vàng và nhãn tên, hỗ trợ bấm **`🎯 Xem`** bay thẳng tới cây hoặc **`✕ Xóa`** gỡ bỏ.
- **Tối ưu `.hud-toolbar`:** Toàn bộ **10 nút** nằm gọn trên **1 dòng duy nhất** ở độ phân giải `1440×900` không cắt chữ; giữ nguyên duy nhất 1 la bàn góc dưới trái (`#hud-compass`).

---

## [v6.0.4] - 2026-12-23 (`2027_01`)
### Triệt Tiêu Răng Cưa Mặt Đường, Hiện Rõ 100% Mũi Tên & Tuyến Đi Liên Hoàn 14 Điểm
- **Khắc phục triệt để kẹt góc rẽ bên Ao 1 ([farm3d.js](static/js/farm3d.js)):** Nâng mặt đường nội bộ (`yOffset: 0.72`) hết răng cưa lô đất cắt ngang; bật `depthTest: false` / `renderOrder: 20..23` cho toàn bộ vòng & mũi tên Street View; đẩy điểm đích **`↪ Rẽ phải qua Ao 1 & Ao 2`** tới `(-3.5, -19.5)` (vượt hẳn khỏi ngã 3 để đường mở rộng thẳng phía trước).
- **Thêm nút `⏮` / `⏭ Đi tiếp đường` (`#btn-tour-next`, tuyến 14 điểm liên hoàn):** Đi thẳng 1 chạm xuyên suốt từ `Cổng chính` → `Hàng cau` → **`Ngã 3 Ao 1`** → **tự rẽ phải qua `Ao 1 & Ao 2` (`* Cây cam`)** → **`Ngã 3 Khu cà trung` (`* Cây ổi`)** → `Đỉnh đồi 711m`.

---

## [v6.0.3] - 2026-12-23 (`2027_01`)
### Sửa Lỗi Kẹt Tại Ngã 3 Ao 1 & Ngã 3 Khu Cà Trung Trong Street View 5D
- **Vòng chỉ hướng vàng & mũi tên rẽ đa hướng tại 2 ngã ba chính ([farm3d.js](static/js/farm3d.js)):** `Ngã 3 Ao 1 & Hàng cau (-24.5, -14.5)` và `Ngã 3 Khu cà trung (13.5, -23.5)` giờ có vòng vàng nổi bật kèm mũi tên rẽ rõ theo từng nhánh đường (loại bỏ hoàn toàn tình trạng mũi tên chồng đè).
- **Thanh nút rẽ nhanh tự động (`#walk-junction-bar`):** Khi đi đến gần ngã 3, tự hiện nút rẽ 1 chạm (**`↪ Rẽ phải qua Ao 1 & Ao 2`**, **`↩ Quay về Hàng cau / Kho`**, **`⬆️ Rẽ trái lên Khu cà trung`**, **`➡️ Đi thẳng nhánh Đông`**, **`⬅️ Quay lại Ao 1 & Ao 2`**).
- **Tự động xoay góc nhìn theo nhánh đường mới** (`shortestAngleDelta` không bị quay vòng 350°), tăng mật độ mũi tên đường (`9.5m`), nâng tầm mắt Street View lên **`+4.8m`** tránh vướng mô dốc/bờ ao và thêm phím xoay **`Q` / `E`**.
- Tinh gọn thanh `.hud-toolbar` (không cắt nút `🏷️ Nhãn lô`) và giữ nút **`✕ Thoát 5D`** luôn gọn trên 1 dòng.

---

## [v6.0.0] - 2026-12-23 (`2027_01`)
### Nâng Cấp Bản Đồ Lên 5D (Địa Hình Google Maps • Street View Dọc Đường • Đi Tới Từng Hàng Cây)
- **Lớp `🗺️ Địa hình Google` (mặc định bật, [farm3d.js](static/js/farm3d.js)):** Tạo texture đất đỏ Bazan Đắk Nông có rãnh luống theo đúng hướng hàng cây, sườn đồi cây xanh có độ cao thực tế và đường sỏi/đất nện (chuyển đổi 1 chạm về lớp màu trạng thái khu đất; giải phóng sạch `dynamicTextures` chống rò rỉ VRAM).
- **Chế độ `🚶 Đi dạo 5D` (Street View):**
  - Mũi tên dẫn đường phát sáng dọc **4 tuyến đường nội bộ** — bấm vào mũi tên trên đường để di chuyển từng bước giống Google Maps Street View.
  - Kéo chuột / 1 ngón nhìn **360°**, lăn chuột phóng to/thu nhỏ, đi bằng phím **`W/A/S/D` / mũi tên** hoặc cụm nút **`▲ Tiến / ▼ Lùi / ◀ / ▶`**.
  - Nút nhảy nhanh tới **`🚪 Cổng chính`**, **`🌴 Hàng cau`**, **`💧 Ao 1 & Ao 2`**, **`⛰️ Khu cà trung`**, **`☕ Khu cà nhỏ`**, hiển thị live **cao độ & độ dốc**.
- **Chế độ `🌳 Tới hàng cây` (66 hàng):** Chọn khu và hàng (`Hàng 1..N` hoặc `◀ / ▶`), camera bay thấp dọc lối đi giữa hàng, **phát sáng dải hành lang hàng cây** kèm nhãn số lượng cây thực tế từ SQLite (`☕ cà phê • 🌶️ tiêu • 🌳 sầu riêng • 🌴 cau • 🍊 khác`). Thêm nút **`🚶`** ngay trong từng dòng của bảng sửa hàng cây (`#modal-rows`).
- **Giữ duy nhất 1 la bàn góc dưới trái (`#hud-compass`)** đồng bộ theo hướng nhìn thực của camera (`camera.getWorldDirection()`).
- Thanh công cụ HUD 3D/5D gọn trên **1 dòng** ở độ phân giải `1440×900`, tối ưu vị trí thanh `#walk-5d-panel` trên cả Desktop & Mobile.

---

## [v5.6.4] - 2026-12-23 (`2027_01`)
### Tinh Gọn La Bàn: Chỉ Giữ Duy Nhất 1 La Bàn Góc Dưới Trái
- **Gỡ bỏ hoàn toàn** hoa gió 3D (kèm 4 Sprite chữ trên sườn đồi Đông Bắc) và 4 nhãn nổi `▲ BẮC / ▼ NAM / ► ĐÔNG / ◄ TÂY` quanh ranh bản đồ ([farm3d.js](static/js/farm3d.js), [styles.css](static/css/styles.css)).
- **Giữ duy nhất 1 la bàn xoay `#hud-compass` góc dưới trái** (`BẮC / NAM / ĐÔNG / TÂY` + dòng đọc hướng nhìn `Nhìn: ...`, bấm vào để căn thẳng hướng Bắc lên trên).

---

## [v5.6.3] - 2026-12-23 (`2027_01`)
### Xử Lý Triệt Để Cache Cũ Trên Google Chrome (`Clear-Site-Data` + `X-TP-Fresh`)
- **Tự động xóa cache cũ của Chrome từ phía Server ([app.py](app.py), [app.js](static/js/app.js)):** Khi tab cũ (chưa gửi header `X-TP-Fresh: 5.6.3`) gọi `/api/bootstrap`, server trả `Clear-Site-Data: "cache"` để ép Chrome xóa sạch bản `index.html` cũ trong disk cache; client mới (`v5.6.3`) gửi `X-TP-Fresh: 5.6.3` nên không bị xóa cache lặp lại.
- **Cập nhật [launch_app.ps1](launch_app.ps1):** Luôn mở `http://127.0.0.1:$Port/?v=563` để bỏ qua cache URL gốc khi bấm nút tắt **`Trang trại T&P`**.

---

## [v5.6.2] - 2026-12-23 (`2027_01`)
### Nâng Cấp La Bàn Đầy Đủ Chữ (`BẮC / NAM / ĐÔNG / TÂY`) & Hiển Thị Hướng Nhìn Trực Tiếp
- **La bàn `#hud-compass` lớn hơn (`84×84px`):** Ghi đầy đủ chữ **`BẮC`** (đỏ), **`NAM`**, **`ĐÔNG`**, **`TÂY`** ngay trên vòng quay thay cho chữ viết tắt `B/N/Đ/T`.
- **Thêm dòng đọc hướng nhìn thời gian thực (`#compass-heading-text`):** Tự cập nhật **`Nhìn: Tây Bắc`**, **`Nhìn: Bắc`**, **`Nhìn: Đông`**, ... khi xoay mô hình 3D.
- **Hiển thị đúng số phiên bản `v5.6.2`** ở góc dưới trái sidebar (thay cho công thức cũ theo số snapshot) để dễ xác nhận trình duyệt đã nạp bản mới nhất.

---

## [v5.6.1] - 2026-12-23 (`2027_01`)
### Chống Cache Trình Duyệt (`no-store`) & Gắn Chữ `BẮC • NAM • ĐÔNG • TÂY` Trực Tiếp Lên Hoa Gió 3D
- **Chống kẹt bản cũ trên trình duyệt ([app.py](app.py)):** Bổ sung header `Cache-Control: no-store, no-cache, must-revalidate, max-age=0` cho `/` và `/static/*.{html,js,css}` *(giữ cache riêng cho `vendor/` và `assets/` để tải nhanh)* — nhấn `F5` hoặc mở lại shortcut Desktop luôn nhận ngay phiên bản mới nhất.
- **Gắn 4 nhãn chữ Sprite (`BẮC`, `NAM`, `ĐÔNG`, `TÂY`) trực tiếp quanh hoa gió 3D ([farm3d.js](static/js/farm3d.js)):** Nằm ngay trong cảnh WebGL cùng 4 nhãn bao quanh ranh và la bàn xoay `#hud-compass` (giải phóng sạch `material.map.dispose()` tránh rò rỉ VRAM).

---

## [v5.6.0] - 2026-12-23 (`2027_01`)
### Bổ Sung Hướng Đông • Tây • Nam • Bắc & La Bàn Xoay Đồng Bộ Trên Mô Hình 3D
- **4 nhãn định hướng trên mô hình 3D (`▲ BẮC`, `▼ NAM`, `► ĐÔNG`, `◄ TÂY`):** Đặt bao quanh ranh trang trại (hướng Bắc `-Z` nổi bật màu đỏ), **luôn hiển thị** kể cả khi bạn tắt **`Nhãn lô đất`**.
- **Hoa gió la bàn 3D trên sườn đồi Đông Bắc:** Nâng cấp mũi tên xanh đơn lẻ cũ thành hoa gió 3D có mũi tên Bắc đỏ, Nam xám sáng và trục Đông–Tây xanh ngọc.
- **La bàn HUD xoay thời gian thực (`#hud-compass`, góc dưới trái):** Đồng bộ góc xoay camera ở cả chế độ WebGL 3D lẫn 2.5D dự phòng (`B:Bắc • N:Nam • Đ:Đông • T:Tây`), hỗ trợ cả nền Sáng/Tối và Mobile. **Bấm vào la bàn** để tự căn thẳng hướng Bắc lên trên (`TOP`).
- **Tối ưu góc nhìn `TOP` (`Trên cao 2D/GPS`):** Lùi camera hợp lý để cả 4 nhãn `BẮC`, `NAM`, `ĐÔNG`, `TÂY` đều nằm trọn trong khung hình, không chạm HUD hay mép dưới.

---

## [v5.5.3] - 2026-12-23 (`2027_01`)
### Sửa Lỗi Cài Đặt Máy Mới (`BuildBackendWarning` / Hỏng `pip`) & Cải Tiến Bộ Script `.bat`
- **Khắc phục triệt để lỗi `pip` bị hỏng trên máy mới ([cai_dat_lan_dau.bat](cai_dat_lan_dau.bat)):**
  - Gỡ bỏ lệnh `pip install --upgrade pip --quiet >nul 2>nul` (nguyên nhân chính gây hỏng giữa chừng thiếu `BuildBackendWarning` trong `pip._vendor.pyproject_hooks`).
  - Tự bỏ qua cài đặt nếu `fastapi`, `uvicorn`, `pydantic` đã có sẵn.
  - Tự động phát hiện và sửa chữa `pip` bị hỏng bằng `ensurepip` và fallback `get-pip.py --force-reinstall`.
- **Cải tiến [launch_app.ps1](launch_app.ps1):** Tự duyệt tất cả bản Python tìm thấy trên máy (ưu tiên bản đã có đủ thư viện), hiện thông báo lỗi cụ thể nếu Windows chặn `python.exe` hoặc máy chủ không khởi động được.
- **Sửa escape `T^&P` trong các file `.bat`** (`cai_dat_lan_dau.bat`, `dong_goi_chuyen_may.bat`, `tao_nut_tat_desktop.bat`) và thêm ghi chú rõ ở đầu `dong_goi_chuyen_may.bat` để tránh bấm nhầm khi muốn mở ứng dụng.
- **Cập nhật [README.md](README.md)** bổ sung mục xử lý nhanh lỗi `BuildBackendWarning` và cảnh báo Windows chặn `python.exe`.

---

## [v5.5.2] - 2026-12-22 (`2027_01`)
### Bổ Sung Nút Tắt Biểu Tượng Xanh (`Trang trại T&P`) & `tao_nut_tat_desktop.bat`
- **Thêm [tao_nut_tat_desktop.bat](tao_nut_tat_desktop.bat):** Bấm đúp 1 chạm để tạo ngay nút tắt biểu tượng xanh **`Trang trại T&P`** ngoài màn hình Desktop **và** **`Mở Trang trại T&P`** ngay trong thư mục dự án.
- **Sửa mã hóa UTF-8 BOM cho [create_desktop_shortcut.ps1](create_desktop_shortcut.ps1):** Đảm bảo tên tiếng Việt có dấu hiển thị chuẩn trên PowerShell 5.1, tự trỏ đúng ổ đĩa hiện tại bằng `$PSScriptRoot`.
- Loại bỏ file `*.lnk` khỏi `.gitignore` và gói ZIP di động (`dong_goi_chuyen_may.bat`) để tránh kẹt đường dẫn ổ đĩa khi sang máy mới.

---

## [v5.5.1] - 2026-12-22 (`2027_01`)
### Đóng Gói Chuyển Máy Trọn Gói (Tự Cài Python + Xuất File ZIP 0.68 MB)
- **Nâng cấp [cai_dat_lan_dau.bat](cai_dat_lan_dau.bat):** Tự động dò Python (bỏ qua stub `WindowsApps`), **tự tải & cài Python 3.12** qua `winget` (hoặc trình cài chính thức nếu thiếu `winget`), tự cài `requirements.txt`, tạo Shortcut Desktop và khởi chạy ứng dụng.
- **Tự động sửa lỗi khi bấm nhầm [khoi_dong.bat](khoi_dong.bat) trên máy mới:** [launch_app.ps1](launch_app.ps1) tự chuyển sang chạy `cai_dat_lan_dau.bat` nếu chưa có Python hoặc thiếu thư viện.
- **Thêm [dong_goi_chuyen_may.bat](dong_goi_chuyen_may.bat):** Tự tắt server chốt an toàn `data/farm_management.db`, loại bỏ file tạm (`.git`, `__pycache__`, `*.log`, `exports`), nén sạch toàn bộ dữ liệu + code + snapshots vào `exports\TrangTraiTP_Portable_YYYYMMDD_HHMM.zip`.
- **Cập nhật [README.md](README.md)** và **[.gitignore](.gitignore)** (`exports/`, `data/security.json`). Tạo snapshot `v5.5_portable_ready` (`8` bản lưu) và xuất sẵn `exports\TrangTraiTP_Portable_20261222_1628.zip` (**0.68 MB**, 35 file).

---

## [v5.5.0] - 2026-12-22 (`2027_01`)
### Hoàn Thiện Mobile Responsive, Tính Di Động (Chuyển Máy) & Bảo Mật Chia Sẻ Link
- **Giao diện Mobile Responsive (`<= 900px`, đã kiểm thử `390×844`):**
  - Chuyển Sidebar thành **Hamburger Drawer trượt (`☰`)** kèm lớp nền mờ và nút đóng **`✕`**.
  - Sắp xếp gọn Topbar (`Trang trại T&P`, `Mùa vụ`, `Tháng`, `☀️ Sáng/Tối` không còn che khuất).
  - Thanh **`⚡ Thao tác nhanh`** và thanh **HUD 3D** cuộn ngang 1 dòng gọn gàng, 0% tràn mép.
  - Thẻ **KPI** hiển thị **2 cột** rõ chữ (thẻ thứ 5 trải rộng 2 cột cân đối).
  - Drawer chi tiết lô đất chuyển thành **Bottom Sheet** dễ bấm bằng ngón tay trên điện thoại.
- **Tính di động & Bộ script 1 chạm (không còn đường dẫn cứng):**
  - Sửa [launch_app.ps1](launch_app.ps1) & [create_desktop_shortcut.ps1](create_desktop_shortcut.ps1) sang đường dẫn tương đối `$PSScriptRoot` và tự dò Python động.
  - Bổ sung [requirements.txt](requirements.txt), [cai_dat_lan_dau.bat](cai_dat_lan_dau.bat), [khoi_dong.bat](khoi_dong.bat), và [chia_se_dien_thoai.bat](chia_se_dien_thoai.bat).
- **Chia sẻ điện thoại & Bảo mật từ xa:**
  - Hỗ trợ biến môi trường `HOST` / `PORT` và **Khóa mã PIN (`APP_PIN` hoặc `data/security.json`)** qua phiên cookie `HttpOnly` kèm màn hình nhập PIN (mặc định tắt khi dùng nội bộ `127.0.0.1` cho tiện lợi).
  - Thu hẹp `CORS` sang danh sách `localhost` / dải IP LAN nội bộ (bỏ `allow_origins=["*"]` đi kèm credentials).

---

## [v5.4.0] - 2026-12-22 (`2027_01`)
### Bấm Xem Ngay Cảnh Báo Vật Tư Sắp Hết & Nâng Cấp Kho Vật Tư
- **Bấm trực tiếp thẻ KPI `Cảnh Báo Vận Hành` hoặc badge `1 sắp hết`:** Tự động mở thẳng **`Chi phí` → `Kho vật tư nông nghiệp`**, cuộn và làm nổi bật thẻ vật tư dưới ngưỡng cảnh báo *(nếu có sâu bệnh mở thì nhảy thẳng tới `Cảnh Báo Sâu Bệnh`)*.
- **Hiển thị rõ ràng vật tư sắp hết:** Thêm badge **`1 sắp hết`** trên nút **`📦 Kho vật tư nông nghiệp`**, banner cảnh báo đỏ đầu kho liệt kê tên/tồn kho/ngưỡng tối thiểu, xếp ưu tiên vật tư sắp hết lên đầu kèm nhãn **`⚠️ SẮP HẾT`**.
- **Thêm nút `✕` xóa vật tư** (`DELETE /api/supplies/{supply_id}`) để người dùng dễ dọn vật tư mẫu không sử dụng.

---

## [v5.3.0] - 2026-12-22 (`2027_01`)
### Căn Thẳng Ao 2 Sát Ao 1, Dải Cà Phê Cạnh Đường & Di Chuyển Cây Cam / Cây Ổi
- **Ao 2 thẳng vuông góc, sát Ao 1 & tách hẳn khỏi đường đi:** Cân chỉnh **`Ao 1`** `(-23.5, -29.0)` và **`Ao 2`** `(-9.2, -35.2)` cùng góc **`rot_y = 0.23`** (hết xiên vẹo), đặt **`Ao 2`** nằm ngay sát bên phải **`Ao 1`** (khe bờ kè gọn ~1.6m) và kéo xa khỏi đường `PATH-NORTH-RIDGE`.
- **Trồng cà phê dọc mép trái đường đi giữa Ao 2 & đường:** Mở rộng ranh `LOT-CF-TRUNG` và tinh chỉnh khoảng hở an toàn (`isInsideBox` khớp chuẩn chiều quay Three.js `rotation.y`) để hàng cà phê mọc thẳng đẹp ngay giữa **`Ao 2`** và tuyến `PATH-NORTH-RIDGE` mà không lấn mặt đường hay thành ao.
- **Di chuyển `Cây cam` & `Cây ổi` đúng vị trí đánh dấu:** Dời **`* Cây cam`** xuống ngay dưới **`Ao 2`** `(-5.8, -22.6)` (giữa Ao 2 và lối đi ngang, nổi bật với 5 quả cam sáng) và **`* Cây ổi`** sang ngay sát bên phải đường đi lên Khu cà trung `(11.8, -36.5)` ngang với **`Ao 2`**.
- **Sửa lỗi dấu quay 2.5D fallback:** Đồng bộ công thức quay `drawPond` trong chế độ dự phòng 2.5D khớp tuyệt đối với Three.js WebGL.

---

## [v5.0.0] - 2026-12-22 (`2027_01`)
### Giao Diện Sáng/Tối Tự Động, Bộ Chọn 48 Icon Đẹp, Quick Bar Pastel & Hướng Dẫn Sử Dụng
- **Bộ chọn 48 Icon đẹp (`#modal-icon-picker`) + API `PUT /api/categories/{code}`:** Không còn phải gõ/để mặc định icon `🧾`! Bấm vào ô icon ở cả 3 form thêm mới hoặc **ngay trên từng dòng danh mục** để chọn icon đẹp. Tự động làm đẹp các icon trùng cũ (`Nước` → `💧`, `Thuốc trừ sâu` → `🧪`, `Điện` → `⚡`, `Chi phí khác` → `💳`, `Cau` → `🌴`) mà giữ nguyên 100% dữ liệu.
- **Đổi màu thanh `⚡ THAO TÁC NHANH` sang tông pastel nhẹ nhàng, dịu mắt** (hài hòa cả ban ngày lẫn ban đêm).
- **Chế độ Nền Sáng / Tối tự động theo giờ:** Ban ngày (`06:00 – 17:59`) tự bật **Sáng** dịu mắt, ban đêm (`18:00 – 05:59`) tự bật **Tối** êm mắt, đồng bộ cả **bầu trời mô hình 3D** và **biểu đồ Chart.js** *(có nút `☀️ Sáng / 🌙 Tối` góc trên phải để chuyển tay)*.
- **Gọn menu bên trái:** Bỏ mục `Sao Lưu & CHANGELOG` khỏi menu chính, thay bằng **nhãn số phiên bản gọn gàng góc dưới trái** (`🔖 v5.x`) — chỉ bấm vào khi cần xem lại lịch sử / khôi phục.
- **Thêm tab `📘 Hướng dẫn sử dụng`** gồm 6 bước ngắn gọn trực quan (kèm nút **`Đối chiếu Bản phác thảo & GPS gốc`**).

---

## [v4.3.0] - 2026-12-22 (`2027_01`)
### Thanh Thao Tác Nhanh Góc Trên Nhiều Màu, Danh Mục Đơn Vị Tính & Gỡ Chấm Xanh Giữa Khu Cà Già
- **Giải đáp & bỏ chấm xanh ở giữa `Khu cà già`:** Đó là chấm biểu tượng cây sầu riêng (`SP-DURIAN` đặt tại `(-56, 12)` có tán lớn hơn hàng cà phê nên dễ gây nhầm lẫn); đã gỡ bỏ hoàn toàn để mặt lô sạch đồng đều.
- **Thêm cột `📏 Danh Mục Đơn Vị Tính` (`type=UNIT`):** Quản lý động 16 đơn vị (`kg`, `yến`, `tạ`, `tấn`, `bao`, `lít`, `chai`, `gói`, `công`, `giờ`, `mét`, `cây`, `bộ`, `đợt`, `chuyến`, `lần`) — tự thêm/xóa & đồng bộ trực tiếp vào form Nhập chi phí *(bảo toàn nguyên vẹn danh mục **`Cau`** và dữ liệu bạn đã tự thêm)*.
- **Đưa thanh `⚡ THAO TÁC NHANH` lên ngay góc trên cùng** (ngay dưới tiêu đề `Trang trại T&P`) với **6 màu nền tương phản nổi bật**: Cam (`+ Nhập chi phí`), Xanh lá (`+ Doanh thu / Thu hoạch`), Xanh dương (`+ Nhật ký`), Đỏ (`+ Báo sâu bệnh`), Tím (`Lưu Backup`), Xanh ngọc (`Góc 3D mặc định`).
- Tối ưu lưới thẻ thu hoạch sang `auto-fit` để tự xếp đều trên 1 hàng kể cả khi bạn thêm nhiều loại cây (`Cau`...).

---

## [v4.2.0] - 2026-12-22 (`2027_01`)
### Thông Thoáng Toàn Bộ Lối Đi Nội Bộ & Tinh Gọn Giao Diện Trang trại T&P
- Tách rời hoàn toàn **`Ao 1 (ngang)`**, **`Ao 2 (dọc)`**, **`Kho`**, **`Trồng cau`**, **`Cau cà phê`** và toàn bộ cây cà phê khỏi cả **4 tuyến lối đi nội bộ** (`isInsideBox` + khoảng hở an toàn dọc mép đường).
- Bỏ dòng tiêu đề `"Bản Sao Số 3D..."` & dòng phụ `"Đồi dốc (684m → 711m)..."`, giữ thanh tiêu đề gọn **`Trang trại T&P`**.
- Bỏ thanh nút chọn khu (`Khu cà già...`) phía dưới khung 3D để mở rộng tầm nhìn bản đồ.

---

## [v4.0.0] - 2026-12-22 (`2027_01`)
### Trang trại T&P — Bản Sạch Tự Nhập Liệu, Danh Mục Động, Lịch Chọn Ngày & Đơn Vị Linh Hoạt
- **Đổi tên thương hiệu:** Cập nhật toàn bộ giao diện & dữ liệu thành **`Trang trại T&P`**.
- **Bỏ dòng chú thích trạng thái** (`Phát triển tốt • Cần tưới...`) trên khung mô hình 3D để màn hình thoáng hơn.
- **Khởi đầu sạch `0 ₫`:** Xóa toàn bộ dữ liệu mẫu doanh thu, chi phí, nhật ký & cảnh báo sâu bệnh để người dùng tự nhập mới từ đầu *(đã tự động sao lưu dữ liệu cũ vào `snapshots/v3.1_backup_before_v4_clean.json`)*.
- **Thêm tab `🗂️ Danh mục` (bảng SQLite `categories`):** Người dùng tự thêm/xóa **Danh mục Chi phí** và **Danh mục Doanh thu (Loại cây / Nguồn thu)** — tự động đồng bộ vào form Chi phí, Thu hoạch & Bảng Lãi/Lỗ.
- **Bỏ chữ `"Riêng cho"`** trong ô chọn phạm vi Chi phí (chỉ hiển thị gọn: `Cà phê`, `Hồ tiêu`, `Sầu riêng`, `Cam / Ổi / Khác`, `Dùng chung toàn trang trại`).
- **Sửa toàn bộ lịch chọn Ngày/Tháng/Năm & chống tràn modal:** Bật `color-scheme: dark`, làm sáng biểu tượng lịch, gắn nút **`📅`** mở popup lịch ngay cạnh mọi ô ngày (`Ngày chi`, `Ngày thu hoạch`, `Nhật ký`, `Sâu bệnh`), và mở rộng modal `680px` để ô `Đơn giá (VNĐ)` hiển thị đầy đủ 100%.
- **Đơn vị tính đa dạng & tách riêng `Tươi / Nhân / Khô`:** Bổ sung dropdown đơn vị tính (`kg`, `yến`, `tạ`, `tấn`, `bao`, `lít`, `chai`, `gói`, `công`, `giờ`, `mét`, `cây`, `bộ`, `đợt`, `chuyến`, `lần`) ở form Chi phí; tách riêng ô **`Tươi / Nhân / Khô`** và chọn linh hoạt đơn vị sản lượng / đơn giá (`kg` / `yến` / `tạ` / `tấn`) ở form Thu hoạch có quy đổi tự động.

---

## [v3.0.0] - 2026-12-22 (`2027_01`)
### Nâng cấp Theo Bản Phác Thảo Giấy, Mùa Vụ 2027, Quản Lý Hàng Cây, Chi Phí & Báo Cáo Lãi / Lỗ
- **Bản đồ 3D theo phác thảo giấy (`farm_sketch_v3.jpg`):**
  - Tái hiện **`31 hàng cà phê`** chạy ngang khu cà già, **`19 hàng cà`** chạy dọc khu cà nhỏ, dải **`Trồng cau`** (bên trái đường) & **`Cau cà phê`** (bên phải phía trên Kho).
  - Bổ sung 3 cây đánh dấu đặc biệt: **`* Cây sầu riêng`** (trong khu 31 hàng), **`* Cây cam`** (góc Ao 2 & đường đi lên), **`* Cây ổi`** (bên phải đường đi lên Khu cà trung).
- **Quản lý thêm / bớt số lượng cây trên từng hàng (`plot_rows`):** Bảng tương tác 66 hàng (`31 + 16 + 19`) với nút **`− / +`** trực tiếp cho **Cà phê, Tiêu, Sầu riêng, Cau, Cam/Ổi**, tự động tính lại tổng cây của từng khu & toàn trang trại.
- **Bắt đầu theo dõi từ mùa vụ `2027`:** Bộ lọc toàn hệ thống đặt mặc định **`Vụ 2027`** (`2027`, `2028`, `2029`, `ALL`). Tự động sao lưu dữ liệu cũ vào `snapshots/v2.1_backup_before_v3.json` trước khi nâng cấp.
- **Đổi tên `"Nhật Ký & Kho Vật Tư"` → `"Chi phí"`:** Bổ sung bảng **`expenses`** & nút **`+ Nhập chi phí mua vào`** tách bạch chi phí riêng cho **Cà phê / Hồ tiêu / Sầu riêng / Cam-Ổi** hoặc **Dùng chung toàn trang trại** (ống nước, điện bơm, nhân công...), giữ nguyên 2 sub-tab **Nhật ký canh tác** và **Kho vật tư**.
- **Thu hoạch theo Tấn & Đơn giá từng loại + Bảng LÃI / LỖ:** Hiển thị sản lượng theo **`tấn`**, đơn giá bán bình quân **`₫/kg`** từng loại cây và **`Bảng Tổng Hợp LÃI / LỖ Mùa Vụ (Doanh Thu − Chi Phí = Lãi / Lỗ)`** kèm 2 biểu đồ đối sánh.

---

## [v2.0.0] - 2026-12-22 (`2026_12`)
### Cập nhật Bản Đồ Vẽ Tay Thực Địa & Mô Phỏng Địa Hình Đồi Dốc 3D
- **Địa hình đồi dốc tự nhiên (`getTerrainHeight`):** Dựng lưới đồi 3D dốc từ đỉnh Bắc (**~711 m**) xuống chân dốc Cổng chính phía Nam (**~684 m**, độ dốc trung bình **~11,8%**), kèm **đường đồng mức mỗi 3 m** (`📐 Đường đồng mức`) và chế độ góc nhìn **`⛰️ Mặt cắt dốc đồi`**.
- **Phân khu theo đúng bản vẽ tay thực địa:**
  - `LOT-CF-GIA` (**Khu cà già — trồng lâu năm**, `1,05 ha`, cao độ `697 m`, dốc `11,5%`, tán dày đậm).
  - `LOT-CF-TRUNG` (**Khu cà trung — trồng dưới 10 năm**, `0,88 ha`, cao độ `706 m`, dốc `14,0%`, có lối đi dọc giữa lô lên đỉnh Bắc).
  - `LOT-CF-NHO` (**Khu cà nhỏ — trồng dưới 6 năm**, `0,94 ha`, cao độ `690 m`, dốc `9,8%`, cây non tán thoáng).
  - Loại trừ vùng **`Đất trống đã múc bỏ, đã bán`** (viền đỏ góc Tây Nam `~0,25 ha`).
- **Hạ tầng thực tế trên sườn đồi:** **`Ao 1 (ngang)`** và **`Ao 2 (dọc)`** san bậc thang phẳng (Ao 2 cao hơn để tưới tự chảy), **`Nhà kho`**, **`CỔNG` chính** (màu xanh lá), **4 tuyến lối đi nội bộ**, **Hàng cau 14 cây** dọc bên trái lối đi chính, và 2 mốc địa danh **`Cổng Trời View` / `Cổng trời`**.
- **Tự động nâng cấp SQLite** từ v1.x sang v2.0 kèm sao lưu Snapshot `v2.0_2026-12-22_hillside` (giữ nguyên toàn bộ các bản snapshot cũ).
- **Đối chiếu song song:** Cập nhật hộp thoại đối chiếu hiển thị cả **Bản đồ vẽ tay thực địa** và **Bản đồ đo đạc 27 mốc GPS gốc**.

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
- `v4.0_tp_clean_start` (`Kỳ 2027_01` | `2026-12-31 13:52:17`) — Khởi tạo Trang trại T&P (bản sạch 0₫ doanh thu/chi phí, thêm Danh mục động, đơn vị kg/yến/tạ/tấn, tách Tươi/Nhân)
- `v6.7.0.11_2026-12-24_144508` (`Kỳ 2027_01` | `2026-12-24 14:45:08`) — Sao lưu an toàn trước khi nâng cấp v6.8.0 (Render Free + Turso Cloud)
- `v6.6.2.10_2026-12-24_132933` (`Kỳ 2027_01` | `2026-12-24 13:29:33`) — Chốt kiểm toán toàn hệ thống v6.6.2 (3 chi phí, 1 thu hoạch 16t tươi = 320tr, 24 danh mục, khấu hao TSCĐ & dự trù g/kg)
- `v6.4.1.9_2026-12-24_085513` (`Kỳ 2027_01` | `2026-12-24 08:55:13`) — Chốt mốc v6.4.1 hoàn chỉnh (bản đồ 5D, 6 cây ghim, khoảng cách cây, Dự trù vật tư, khấu hao TSCĐ)
- `v6.2.8_2026-12-23_150657` (`Kỳ 2027_01` | `2026-12-23 15:06:57`) — Sao lưu v6.2 sau khi sửa lỗi Backup/Restore (bảo toàn 6 cây ghim & 23 danh mục)
- `v4.0_tp_clean_start` (`Kỳ 2027_01` | `2026-12-22 14:56:10`) — Khởi tạo Trang trại T&P (bản sạch 0₫ doanh thu/chi phí, thêm Danh mục động, đơn vị kg/yến/tạ/tấn, tách Tươi/Nhân)
- `v3.0_2027_init` (`Kỳ 2027_01` | `2026-12-22 14:29:28`) — Nâng cấp v3.0: bản phác thảo giấy (31 hàng, 19 hàng, cau, sầu riêng, cam, ổi), mùa vụ 2027, Chi phí & Lãi/Lỗ
- `v2.0_2026-12-22_hillside` (`Kỳ 2026_12` | `2026-12-22 14:04:11`) — Cập nhật bản đồ vẽ tay thực địa v2.0 (đồi dốc, 3 khu cà, Ao 1 ngang, Ao 2 dọc, hàng cau, cổng chính & đất đã bán)
- `v1.1_2026-12-22_114210` (`Kỳ 2026_12` | `2026-12-22 11:42:10`) — Sao lưu trạng thái canh tác, kho vật tư & sản lượng mới nhất
- `v1.0_2026-12-22` (`Kỳ 2026_12`) — Khởi tạo dữ liệu nền trang trại vụ mùa 2026-2027.
<!-- SNAPSHOT_HISTORY_END -->
