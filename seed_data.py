# -*- coding: utf-8 -*-
"""
Dữ liệu khởi tạo chuẩn cho Hệ Thống Quản Lý Trang Trại Thông Minh 3D.
Tái hiện chính xác 27 mốc đo đạc GPS từ ảnh vệ tinh thực địa:
Lat: 12.439884329148, Lng: 107.830174863338 (Đắk Nông - Tây Nguyên).
"""

FARM_META = {
    "name": "Trang Trại Cà Phê & Hồ Tiêu Thông Minh Đắk Nông",
    "owner": "Ban Quản Lý Trang Trại Công Nghệ Cao",
    "location": "Đắk Nông, Tây Nguyên",
    "lat": 12.439884329148,
    "lng": 107.830174863338,
    "total_area_m2": 31200,
    "perimeter_m": 706.1,
    "elevation_m": 685,
    "soil_type": "Đất đỏ Bazan tầng dày",
    "default_season": "2026-2027",
    "available_seasons": ["2026-2027", "2025-2026", "2024-2025"],
}

# 27 Mốc ranh giới thực tế (Đơn vị: mét so với tâm ngắm Crosshair (0, 0); +X: Đông, -X: Tây, -Z: Bắc, +Z: Nam)
BOUNDARY_VERTICES_27 = [
    {"id": 1, "x": -16.5, "z": 55.0, "edge_m": 60.12, "note": "Đỉnh góc khuyết chữ V phía Nam (19°)"},
    {"id": 2, "x": -54.0, "z": 102.0, "edge_m": 17.38, "note": "Góc Tây Nam giáp khúc cua đường"},
    {"id": 3, "x": -63.5, "z": 87.4, "edge_m": 22.86, "note": "Mặt đường phía Tây"},
    {"id": 4, "x": -76.5, "z": 68.6, "edge_m": 22.51, "note": "Mặt đường phía Tây"},
    {"id": 5, "x": -89.5, "z": 50.2, "edge_m": 24.90, "note": "Mặt đường phía Tây"},
    {"id": 6, "x": -101.5, "z": 28.4, "edge_m": 18.45, "note": "Cổng phụ phía Tây (Ghim GPS)"},
    {"id": 7, "x": -100.0, "z": 10.0, "edge_m": 26.87, "note": "Ranh Tây trung tâm"},
    {"id": 8, "x": -95.0, "z": -16.4, "edge_m": 27.61, "note": "Ranh Tây ngang hồ nước"},
    {"id": 9, "x": -89.5, "z": -43.5, "edge_m": 33.34, "note": "Ranh Tây Bắc"},
    {"id": 10, "x": -82.5, "z": -76.1, "edge_m": 22.18, "note": "Ranh Tây Bắc"},
    {"id": 11, "x": -75.5, "z": -97.1, "edge_m": 17.48, "note": "Sườn đỉnh Bắc"},
    {"id": 12, "x": -66.5, "z": -112.1, "edge_m": 7.30, "note": "Mũi cực Bắc (Tây)"},
    {"id": 13, "x": -60.2, "z": -115.8, "edge_m": 7.35, "note": "Mũi cực Bắc (Giữa - tổng 12->14: 14,65m)"},
    {"id": 14, "x": -53.0, "z": -117.2, "edge_m": 19.92, "note": "Mũi cực Bắc (Đông)"},
    {"id": 15, "x": -36.5, "z": -106.0, "edge_m": 19.33, "note": "Ranh Đông Bắc giáp rừng"},
    {"id": 16, "x": -20.2, "z": -95.6, "edge_m": 22.32, "note": "Ranh Đông Bắc"},
    {"id": 17, "x": -1.8, "z": -83.0, "edge_m": 25.23, "note": "Ranh Đông Bắc thẳng trục tâm"},
    {"id": 18, "x": 19.0, "z": -68.7, "edge_m": 29.18, "note": "Ranh Đông Bắc"},
    {"id": 19, "x": 31.5, "z": -42.3, "edge_m": 24.36, "note": "Ranh Đông"},
    {"id": 20, "x": 44.2, "z": -21.5, "edge_m": 7.22, "note": "Điểm gấp khúc Đông"},
    {"id": 21, "x": 42.5, "z": -14.5, "edge_m": 68.71, "note": "Đầu cạnh thẳng dài 68,71m phía Đông"},
    {"id": 22, "x": 75.5, "z": 45.8, "edge_m": 33.87, "note": "Ranh Đông Nam"},
    {"id": 23, "x": 92.5, "z": 75.1, "edge_m": 10.50, "note": "Góc Đông Nam"},
    {"id": 24, "x": 96.2, "z": 84.9, "edge_m": 34.24, "note": "Góc tiếp giáp mặt đường phía Nam"},
    {"id": 25, "x": 62.4, "z": 90.3, "edge_m": 43.91, "note": "Mặt đường phía Nam"},
    {"id": 26, "x": 19.1, "z": 97.2, "edge_m": 1.65, "note": "Sát cổng chính phía Nam"},
    {"id": 27, "x": 17.5, "z": 97.44, "edge_m": 54.46, "note": "Cổng chính phía Nam (352°, cách tâm 99,00m)"},
]

INFRASTRUCTURE_3D = {
    "pond": {
        "id": "INFRA-POND",
        "name": "Hồ Chứa Nước Tưới Trung Tâm",
        "center": {"x": -19.0, "z": -14.0},
        "size": {"width": 22.0, "depth": 18.0},
        "capacity_m3": 1850,
        "water_level_percent": 82,
        "description": "Hồ tích trữ nước tưới nhỏ giọt & phun mưa bán tự động cho toàn bộ 5 lô canh tác."
    },
    "warehouse": {
        "id": "INFRA-WAREHOUSE",
        "name": "Nhà Kho Vật Tư & Sân Phơi Nông Sản",
        "center": {"x": -6.0, "z": 26.0},
        "size": {"width": 16.0, "depth": 18.0},
        "area_m2": 480,
        "description": "Khu tập kết phân bón, máy bơm trung tâm, trạm trộn dinh dưỡng và sân phơi cà phê/hồ tiêu."
    }
}

INITIAL_PLOTS = [
    {
        "id": "LOT-CF-01",
        "code": "CF-01",
        "name": "Lô Cà Phê Tây Nam",
        "crop_type": "COFFEE",
        "variety": "Cà phê Robusta TR4",
        "intercrop_variety": "",
        "area_m2": 8200,
        "planted_year": 2019,
        "tree_count": 880,
        "intercrop_count": 0,
        "status": "HARVESTING",
        "moisture_percent": 66.0,
        "soil_ph": 5.8,
        "irrigation_mode": "Tưới béc phun mưa gốc",
        "notes": "Lô mặt tiền đường Tây, cây sinh trưởng rất đồng đều, đang thu hoạch đợt chính vụ.",
        "polygon_xz": [
            [-53.0, 97.5],
            [-62.0, 85.0],
            [-74.5, 67.0],
            [-87.5, 49.0],
            [-98.5, 28.0],
            [-97.0, 11.0],
            [-21.0, 8.0],
            [-19.5, 51.0]
        ],
        "soil_history": [
            {"date": "2026-05-12", "action": "Bón vôi Dolomite (800kg) + 5 tấn phân chuồng ủ nấm Trichoderma", "soil_ph_after": 5.8, "cost_vnd": 6800000},
            {"date": "2025-05-18", "action": "Cày rãnh ép xanh vỏ cà phê & bổ sung lân nung chảy Văn Điển", "soil_ph_after": 5.6, "cost_vnd": 5200000}
        ]
    },
    {
        "id": "LOT-CF-02",
        "code": "CF-02",
        "name": "Lô Cà Phê Tây Bắc",
        "crop_type": "COFFEE",
        "variety": "Cà phê Robusta Thiện Trường",
        "intercrop_variety": "",
        "area_m2": 7400,
        "planted_year": 2020,
        "tree_count": 810,
        "intercrop_count": 0,
        "status": "HEALTHY",
        "moisture_percent": 71.0,
        "soil_ph": 5.9,
        "irrigation_mode": "Tưới nhỏ giọt bù áp",
        "notes": "Khu vực phía Bắc hồ nước, độ ẩm đất ổn định, bộ tán khỏe sau tỉa cành tạo hình.",
        "polygon_xz": [
            [-96.5, 4.0],
            [-92.5, -16.0],
            [-87.0, -43.0],
            [-80.0, -75.0],
            [-73.2, -95.5],
            [-65.0, -109.5],
            [-55.0, -113.5],
            [-33.0, -28.0],
            [-34.0, 2.0]
        ],
        "soil_history": [
            {"date": "2026-04-25", "action": "Bón phân hữu cơ vi sinh Sông Gianh (3.5 tấn) + Humic kích rễ", "soil_ph_after": 5.9, "cost_vnd": 7100000}
        ]
    },
    {
        "id": "LOT-XC-01",
        "code": "XC-01",
        "name": "Khu Xen Canh Đông Bắc",
        "crop_type": "INTERCROP",
        "variety": "Cà phê Robusta TRS1",
        "intercrop_variety": "Sầu riêng Ri6 & Bơ Booth 7",
        "area_m2": 5800,
        "planted_year": 2021,
        "tree_count": 460,
        "intercrop_count": 88,
        "status": "NEEDS_CARE",
        "moisture_percent": 51.0,
        "soil_ph": 5.5,
        "irrigation_mode": "Tưới nhỏ giọt 2 tầng độc lập",
        "notes": "Độ ẩm đất giảm nhẹ xuống 51%, cần tưới bổ sung đợt khô và bón Kali nuôi trái sầu riêng/cà phê.",
        "polygon_xz": [
            [-50.5, -113.0],
            [-36.0, -103.0],
            [-20.5, -93.0],
            [-2.5, -80.5],
            [17.0, -67.0],
            [29.0, -42.0],
            [40.5, -21.0],
            [39.5, -14.5],
            [4.0, -7.0],
            [-27.5, -29.0]
        ],
        "soil_history": [
            {"date": "2026-06-02", "action": "Trồng thảm cỏ lạc dại giữ ẩm & bón vôi cân bằng pH vùng rễ sầu riêng", "soil_ph_after": 5.5, "cost_vnd": 4900000}
        ]
    },
    {
        "id": "LOT-HT-01",
        "code": "HT-01",
        "name": "Lô Hồ Tiêu Đông Trung Tâm",
        "crop_type": "PEPPER",
        "variety": "Hồ tiêu Vĩnh Linh (leo trụ muồng sống)",
        "intercrop_variety": "",
        "area_m2": 4600,
        "planted_year": 2020,
        "tree_count": 720,
        "intercrop_count": 0,
        "status": "PEST_ALERT",
        "moisture_percent": 64.0,
        "soil_ph": 5.7,
        "irrigation_mode": "Tưới nhỏ giọt quanh tán + rãnh thoát nước xương cá",
        "notes": "Phát hiện 16 trụ có biểu hiện rệp sáp gốc & vàng lá cục bộ ở mép Đông, cần xử lý sinh học.",
        "polygon_xz": [
            [6.5, -2.0],
            [40.0, -9.5],
            [72.0, 42.0],
            [8.5, 36.0]
        ],
        "soil_history": [
            {"date": "2026-05-28", "action": "Nạo vét rãnh thoát nước chống úng & tưới chế phẩm nấm đối kháng Trichoderma", "soil_ph_after": 5.7, "cost_vnd": 4300000}
        ]
    },
    {
        "id": "LOT-XC-02",
        "code": "XC-02",
        "name": "Khu Xen Canh Cà Phê - Tiêu Đông Nam",
        "crop_type": "INTERCROP",
        "variety": "Cà phê Robusta TR9",
        "intercrop_variety": "Hồ tiêu Lộc Ninh trụ sống",
        "area_m2": 4100,
        "planted_year": 2018,
        "tree_count": 370,
        "intercrop_count": 230,
        "status": "HEALTHY",
        "moisture_percent": 69.0,
        "soil_ph": 6.0,
        "irrigation_mode": "Tưới phun mưa tầm thấp tiết kiệm nước",
        "notes": "Giáp mặt đường chính phía Nam, cực kỳ thuận lợi vận chuyển nông sản, mô hình kép hiệu quả cao.",
        "polygon_xz": [
            [9.0, 41.0],
            [74.0, 47.0],
            [89.5, 74.0],
            [93.0, 82.8],
            [61.5, 87.8],
            [20.5, 94.2],
            [6.5, 53.0]
        ],
        "soil_history": [
            {"date": "2026-05-05", "action": "Ủ phân hữu cơ vi sinh từ vỏ cà phê + bổ sung trung vi lượng Ca-Mg-Si", "soil_ph_after": 6.0, "cost_vnd": 4600000}
        ]
    }
]

INITIAL_SUPPLIES = [
    {"id": "SUP-NPK-01", "name": "Phân bón NPK Đầu Trâu 16-16-8+TE", "category": "FERTILIZER", "stock_quantity": 1850.0, "min_threshold": 400.0, "unit": "kg", "unit_price_vnd": 16500},
    {"id": "SUP-KALI-02", "name": "Phân Kali Sunfat (K2SO4) nuôi hạt/trái", "category": "FERTILIZER", "stock_quantity": 920.0, "min_threshold": 250.0, "unit": "kg", "unit_price_vnd": 19500},
    {"id": "SUP-ORG-03", "name": "Phân hữu cơ vi sinh Quế Lâm", "category": "ORGANIC", "stock_quantity": 4200.0, "min_threshold": 1000.0, "unit": "kg", "unit_price_vnd": 5200},
    {"id": "SUP-BIO-04", "name": "Chế phẩm sinh học Trichoderma - Bacillus", "category": "PESTICIDE_BIO", "stock_quantity": 48.0, "min_threshold": 15.0, "unit": "kg", "unit_price_vnd": 135000},
    {"id": "SUP-BVTV-05", "name": "Tinh dầu Neem sinh học đặc trị rệp sáp/tuyến trùng", "category": "PESTICIDE_BIO", "stock_quantity": 12.0, "min_threshold": 15.0, "unit": "lít", "unit_price_vnd": 245000},
    {"id": "SUP-FUEL-06", "name": "Điện/Nhiên liệu vận hành trạm bơm tưới", "category": "IRRIGATION", "stock_quantity": 650.0, "min_threshold": 150.0, "unit": "giờ bơm", "unit_price_vnd": 42000}
]

INITIAL_CARE_LOGS = [
    {
        "id": "LOG-20261218-01",
        "plot_id": "LOT-CF-01",
        "season": "2026-2027",
        "log_date": "2026-12-18",
        "activity_type": "PRUNING",
        "title": "Vệ sinh vườn & cắt cành tăm sau đợt hái bói",
        "supply_id": None,
        "supply_qty": 0,
        "supply_cost_vnd": 0,
        "labor_cost_vnd": 2400000,
        "total_cost_vnd": 2400000,
        "performer": "Tổ canh tác 1",
        "notes": "Tạo độ thông thoáng tán trước khi thu hoạch đại trà đợt cuối tháng 12."
    },
    {
        "id": "LOG-20261214-02",
        "plot_id": "LOT-CF-02",
        "season": "2026-2027",
        "log_date": "2026-12-14",
        "activity_type": "IRRIGATION",
        "title": "Tưới nhỏ giọt giữ ẩm mùa khô đợt 1",
        "supply_id": "SUP-FUEL-06",
        "supply_qty": 24.0,
        "supply_cost_vnd": 1008000,
        "labor_cost_vnd": 600000,
        "total_cost_vnd": 1608000,
        "performer": "Kỹ thuật viên Minh",
        "notes": "Độ ẩm đất đạt 71%, áp suất đường ống ổn định."
    },
    {
        "id": "LOG-20261210-03",
        "plot_id": "LOT-XC-01",
        "season": "2026-2027",
        "log_date": "2026-12-10",
        "activity_type": "FERTILIZING",
        "title": "Bón phân Kali Sunfat dưỡng chất lượng hạt & cây ăn trái",
        "supply_id": "SUP-KALI-02",
        "supply_qty": 220.0,
        "supply_cost_vnd": 4290000,
        "labor_cost_vnd": 1100000,
        "total_cost_vnd": 5390000,
        "performer": "Tổ canh tác 2",
        "notes": "Kết hợp kiểm tra tầng tán sầu riêng Ri6."
    },
    {
        "id": "LOG-20261205-04",
        "plot_id": "LOT-HT-01",
        "season": "2026-2027",
        "log_date": "2026-12-05",
        "activity_type": "PEST_CONTROL",
        "title": "Tưới phòng nấm rễ Trichoderma & phun tinh dầu Neem vùng gốc",
        "supply_id": "SUP-BIO-04",
        "supply_qty": 12.0,
        "supply_cost_vnd": 1620000,
        "labor_cost_vnd": 950000,
        "total_cost_vnd": 2570000,
        "performer": "Kỹ thuật viên Hùng",
        "notes": "Khoanh vùng 16 trụ mép Đông có dấu hiệu rệp sáp."
    },
    {
        "id": "LOG-20261122-05",
        "plot_id": "LOT-XC-02",
        "season": "2026-2027",
        "log_date": "2026-11-22",
        "activity_type": "FERTILIZING",
        "title": "Bón thúc NPK 16-16-8+TE nuôi gié tiêu & nhân cà phê",
        "supply_id": "SUP-NPK-01",
        "supply_qty": 260.0,
        "supply_cost_vnd": 4290000,
        "labor_cost_vnd": 1050000,
        "total_cost_vnd": 5340000,
        "performer": "Tổ canh tác 1",
        "notes": "Tỷ lệ đậu chuỗi tiêu đạt trên 90%."
    },
    {
        "id": "LOG-20261015-06",
        "plot_id": "LOT-CF-01",
        "season": "2026-2027",
        "log_date": "2026-10-15",
        "activity_type": "FERTILIZING",
        "title": "Bón NPK đợt cuối mùa mưa chắc nhân cà phê",
        "supply_id": "SUP-NPK-01",
        "supply_qty": 350.0,
        "supply_cost_vnd": 5775000,
        "labor_cost_vnd": 1400000,
        "total_cost_vnd": 7175000,
        "performer": "Tổ canh tác 1",
        "notes": "Cây nuôi quả đồng đều."
    },
    {
        "id": "LOG-20251212-07",
        "plot_id": "LOT-CF-01",
        "season": "2025-2026",
        "log_date": "2025-12-12",
        "activity_type": "FERTILIZING",
        "title": "Phục hồi vườn sau thu hoạch vụ 2025-2026",
        "supply_id": "SUP-ORG-03",
        "supply_qty": 1800.0,
        "supply_cost_vnd": 9360000,
        "labor_cost_vnd": 2200000,
        "total_cost_vnd": 11560000,
        "performer": "Tổ canh tác 1",
        "notes": "Bổ sung hữu cơ nền."
    },
    {
        "id": "LOG-20251120-08",
        "plot_id": "LOT-HT-01",
        "season": "2025-2026",
        "log_date": "2025-11-20",
        "activity_type": "WEEDING",
        "title": "Phát cỏ thảm thực vật & vệ sinh trụ muồng sống",
        "supply_id": None,
        "supply_qty": 0,
        "supply_cost_vnd": 0,
        "labor_cost_vnd": 3800000,
        "total_cost_vnd": 3800000,
        "performer": "Tổ canh tác 2",
        "notes": "Giữ thảm cỏ cao 10cm chống xói mòn."
    }
]

INITIAL_HARVESTS = [
    {
        "id": "HARV-20261220-01",
        "plot_id": "LOT-CF-01",
        "season": "2026-2027",
        "harvest_date": "2026-12-20",
        "crop_category": "COFFEE",
        "product_form": "Cà phê tươi -> Cà phê nhân xô",
        "fresh_weight_kg": 13600.0,
        "dry_weight_kg": 3100.0,
        "unit_price_vnd": 119000,
        "revenue_vnd": 368900000,
        "quality_note": "Tỷ lệ quả chín 96%, ẩm độ nhân 12.5%"
    },
    {
        "id": "HARV-20261216-02",
        "plot_id": "LOT-CF-02",
        "season": "2026-2027",
        "harvest_date": "2026-12-16",
        "crop_category": "COFFEE",
        "product_form": "Cà phê tươi -> Cà phê nhân xô",
        "fresh_weight_kg": 11900.0,
        "dry_weight_kg": 2720.0,
        "unit_price_vnd": 118500,
        "revenue_vnd": 322320000,
        "quality_note": "Hạt sàng 18 đạt tỷ lệ cao"
    },
    {
        "id": "HARV-20261212-03",
        "plot_id": "LOT-XC-01",
        "season": "2026-2027",
        "harvest_date": "2026-12-12",
        "crop_category": "INTERCROP",
        "product_form": "Cà phê nhân + Sầu riêng/Bơ xen canh",
        "fresh_weight_kg": 7400.0,
        "dry_weight_kg": 2150.0,
        "unit_price_vnd": 122000,
        "revenue_vnd": 262300000,
        "quality_note": "Thu cà phê đợt chính + bơ Booth cuối vụ"
    },
    {
        "id": "HARV-20261208-04",
        "plot_id": "LOT-HT-01",
        "season": "2026-2027",
        "harvest_date": "2026-12-08",
        "crop_category": "PEPPER",
        "product_form": "Hồ tiêu tươi -> Hồ tiêu đen khô",
        "fresh_weight_kg": 4350.0,
        "dry_weight_kg": 1480.0,
        "unit_price_vnd": 146000,
        "revenue_vnd": 216080000,
        "quality_note": "Dung trọng tiêu khô đạt 570 g/lít"
    },
    {
        "id": "HARV-20261219-05",
        "plot_id": "LOT-XC-02",
        "season": "2026-2027",
        "harvest_date": "2026-12-19",
        "crop_category": "INTERCROP",
        "product_form": "Cà phê nhân + Hồ tiêu khô xen canh",
        "fresh_weight_kg": 6800.0,
        "dry_weight_kg": 1920.0,
        "unit_price_vnd": 128000,
        "revenue_vnd": 245760000,
        "quality_note": "Thu hoạch kép cà phê TR9 và tiêu trụ sống"
    },
    {
        "id": "HARV-20251222-06",
        "plot_id": "LOT-CF-01",
        "season": "2025-2026",
        "harvest_date": "2025-12-22",
        "crop_category": "COFFEE",
        "product_form": "Cà phê tươi -> Cà phê nhân xô",
        "fresh_weight_kg": 12800.0,
        "dry_weight_kg": 2900.0,
        "unit_price_vnd": 105000,
        "revenue_vnd": 304500000,
        "quality_note": "Tổng kết vụ 2025-2026 lô Tây Nam"
    },
    {
        "id": "HARV-20251218-07",
        "plot_id": "LOT-HT-01",
        "season": "2025-2026",
        "harvest_date": "2025-12-18",
        "crop_category": "PEPPER",
        "product_form": "Hồ tiêu tươi -> Hồ tiêu đen khô",
        "fresh_weight_kg": 4600.0,
        "dry_weight_kg": 1560.0,
        "unit_price_vnd": 132000,
        "revenue_vnd": 205920000,
        "quality_note": "Tổng kết vụ tiêu 2025-2026"
    }
]

INITIAL_PEST_REPORTS = [
    {
        "id": "PEST-20261220-01",
        "plot_id": "LOT-HT-01",
        "season": "2026-2027",
        "report_date": "2026-12-20",
        "pest_name": "Rệp sáp gốc & vàng lá thối rễ nhẹ cục bộ",
        "severity": "HIGH",
        "affected_trees": 16,
        "status": "OPEN",
        "treatment_plan": "Khoanh rãnh cách ly nước chảy tràn, tưới Tinh dầu Neem sinh học + nấm đối kháng Trichoderma 2 lần cách nhau 7 ngày."
    },
    {
        "id": "PEST-20261115-02",
        "plot_id": "LOT-CF-02",
        "season": "2026-2027",
        "report_date": "2026-11-15",
        "pest_name": "Mọt đục quả cà phê cuối vụ mưa",
        "severity": "LOW",
        "affected_trees": 12,
        "status": "RESOLVED",
        "treatment_plan": "Treo bẫy sinh học Brocap và thu gom quả rụng tiêu hủy."
    }
]
