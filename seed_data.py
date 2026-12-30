# -*- coding: utf-8 -*-
"""
Dữ liệu khởi tạo v3.0 (Bắt đầu theo dõi từ Mùa vụ 2027).
Đồng bộ đầy đủ bản đồ vệ tinh đồi dốc + bản phác thảo giấy chi tiết:
- Bên trái lối đi chính (Khu cà già): 31 hàng cà phê + cây sầu riêng
- Dọc lối đi chính: bên trái "trồng cau", bên phải phía trên Kho "trồng cau cà phê"
- Bên phải phía dưới đường ngang (Khu cà nhỏ): 19 hàng cà
- Khu cà trung (đỉnh đồi Bắc): 16 hàng cà + đường đi dọc ở giữa
- Các cây đặc biệt theo phác thảo: * cây sầu riêng, * cây cam (góc Ao 2), * cây ổi (cạnh đường đi)
- Theo dõi đầy đủ: Chi phí mua vào (riêng Cà phê / Tiêu / Sầu riêng / Trái cây / Toàn trang trại),
  Thu hoạch theo TẤN & đơn giá bán từng loại, và Bảng Lãi / Lỗ (Doanh thu - Chi phí).
"""

MAP_VERSION = "v4.0_tp_clean"

FARM_META = {
    "name": "Trang trại T&P",
    "owner": "Trang trại T&P",
    "location": "Gần Cổng Trời View, Đắk Nông (Tây Nguyên)",
    "lat": 12.439884329148,
    "lng": 107.830174863338,
    "total_area_m2": 31200,
    "active_area_m2": 28700,
    "sold_area_m2": 2500,
    "perimeter_m": 706.1,
    "elevation_base_m": 684,
    "elevation_peak_m": 711,
    "avg_slope_percent": 11.8,
    "soil_type": "Đất đỏ Bazan sườn đồi thoát nước tốt",
    "default_season": "2027",
    "available_seasons": ["2027", "2028", "2029"],
    "map_version": MAP_VERSION,
}

TERRAIN_CONFIG = {
    "base_elevation_m": 684.0,
    "max_rel_height": 27.0,
    "north_slope_factor": 0.118,
    "west_slope_factor": 0.024,
    "undulation_amp": 1.15,
    "contour_step_m": 3.0,
}

BOUNDARY_VERTICES_27 = [
    {"id": 1, "x": -16.5, "z": 55.0, "edge_m": 60.12, "note": "Gần khu Cổng chính phía Nam"},
    {"id": 2, "x": -54.0, "z": 102.0, "edge_m": 17.38, "note": "Góc Tây Nam (vùng đất trống đã bán)"},
    {"id": 3, "x": -63.5, "z": 87.4, "edge_m": 22.86, "note": "Mặt đường Tây (vùng đã bán)"},
    {"id": 4, "x": -76.5, "z": 68.6, "edge_m": 22.51, "note": "Điểm ranh đỏ cắt ngang (giáp đất đã bán)"},
    {"id": 5, "x": -89.5, "z": 50.2, "edge_m": 24.90, "note": "Mặt đường phía Tây (Khu cà già)"},
    {"id": 6, "x": -101.5, "z": 28.4, "edge_m": 18.45, "note": "Gần điểm Cổng Trời View"},
    {"id": 7, "x": -100.0, "z": 10.0, "edge_m": 26.87, "note": "Ranh Tây trung tâm (Khu cà già)"},
    {"id": 8, "x": -95.0, "z": -16.4, "edge_m": 27.61, "note": "Ranh Tây (Khu cà già)"},
    {"id": 9, "x": -89.5, "z": -43.5, "edge_m": 33.34, "note": "Ranh Tây Bắc (Khu cà già)"},
    {"id": 10, "x": -82.5, "z": -76.1, "edge_m": 22.18, "note": "Điểm chia Khu cà già / Khu cà trung"},
    {"id": 11, "x": -75.5, "z": -97.1, "edge_m": 17.48, "note": "Sườn đỉnh đồi phía Bắc"},
    {"id": 12, "x": -66.5, "z": -112.1, "edge_m": 7.30, "note": "Đỉnh đồi cực Bắc (Tây)"},
    {"id": 13, "x": -60.2, "z": -115.8, "edge_m": 7.35, "note": "Đỉnh đồi cực Bắc (Giữa)"},
    {"id": 14, "x": -53.0, "z": -117.2, "edge_m": 19.92, "note": "Đỉnh đồi cực Bắc (Đông)"},
    {"id": 15, "x": -36.5, "z": -106.0, "edge_m": 19.33, "note": "Ranh Đông Bắc (Khu cà trung)"},
    {"id": 16, "x": -20.2, "z": -95.6, "edge_m": 22.32, "note": "Ranh Đông Bắc"},
    {"id": 17, "x": -1.8, "z": -83.0, "edge_m": 25.23, "note": "Ranh Đông Bắc"},
    {"id": 18, "x": 19.0, "z": -68.7, "edge_m": 29.18, "note": "Ranh Đông Bắc"},
    {"id": 19, "x": 31.5, "z": -42.3, "edge_m": 24.36, "note": "Ranh Đông giáp lối đi ngang Ao 1"},
    {"id": 20, "x": 44.2, "z": -21.5, "edge_m": 7.22, "note": "Đầu lối đi ngang phía Đông"},
    {"id": 21, "x": 42.5, "z": -14.5, "edge_m": 68.71, "note": "Cạnh dài sườn Đông (Khu cà nhỏ)"},
    {"id": 22, "x": 75.5, "z": 45.8, "edge_m": 33.87, "note": "Ranh Đông Nam (Khu cà nhỏ)"},
    {"id": 23, "x": 92.5, "z": 75.1, "edge_m": 10.50, "note": "Góc Đông Nam"},
    {"id": 24, "x": 96.2, "z": 84.9, "edge_m": 34.24, "note": "Mặt đường phía Nam (Khu cà nhỏ)"},
    {"id": 25, "x": 62.4, "z": 90.3, "edge_m": 43.91, "note": "Mặt đường phía Nam"},
    {"id": 26, "x": 19.1, "z": 97.2, "edge_m": 1.65, "note": "Lối vào Cổng chính"},
    {"id": 27, "x": 17.5, "z": 97.44, "edge_m": 54.46, "note": "Chân dốc phía Nam (Mép trái lối vào CỔNG)"},
]

ACTIVE_BOUNDARY_XZ = [
    [-90.0, 56.0], [-93.0, 24.0], [-93.0, -10.0], [-88.0, -42.0],
    [-74.0, -68.0], [-46.0, -94.0], [-10.0, -110.0], [24.0, -106.0],
    [48.0, -86.0], [70.0, -56.0], [82.0, -24.0], [88.0, 18.0],
    [94.0, 68.0], [96.0, 114.0], [40.0, 108.0], [-12.0, 108.0],
    [-24.0, 110.0], [-28.0, 54.0],
]

EXCLUDED_SOLD_ZONE = {
    "id": "ZONE-SOLD",
    "name": "Đất trống đã múc bỏ, đã bán",
    "area_m2": 2500,
    "polygon_xz": [
        [-90.0, 56.0], [-28.0, 54.0], [-28.0, 110.0], [-82.0, 114.0],
    ],
}

INFRASTRUCTURE_3D = {
    "pond_1": {
        "id": "INFRA-POND-1",
        "name": "Ao 1",
        "center": {"x": -7.5, "z": -14.0},
        "size": {"width": 24.0, "depth": 12.0},
        "real_width_m": 7.0,
        "real_length_m": 12.0,
        "area_m2": 84.0,
        "rot_y": 0.0,
        "capacity_m3": 1150,
        "water_level_percent": 84,
        "description": "Ao chứa nước tưới chính (7 m × 12 m = 84 m²) nằm ngang theo bản vẽ mới.",
    },
    "pond_manure": {
        "id": "INFRA-POND-MANURE",
        "name": "Ao phân",
        "center": {"x": -0.5, "z": -27.5},
        "size": {"width": 9.5, "depth": 14.5},
        "rot_y": 0.0,
        "description": "Ao ủ phân nằm giữa phía trên Ao 1 và bên trái Ao 2.",
    },
    "pond_2": {
        "id": "INFRA-POND-2",
        "name": "Ao 2",
        "center": {"x": 12.0, "z": -21.5},
        "size": {"width": 13.5, "depth": 26.5},
        "real_width_m": 5.0,
        "real_length_m": 15.0,
        "area_m2": 75.0,
        "rot_y": 0.0,
        "capacity_m3": 920,
        "water_level_percent": 79,
        "description": "Ao chứa nước bậc trên (5 m × 15 m = 75 m²) nằm dọc sát bên phải Ao 1 & Ao phân (tổng 2 ao: 159 m²).",
    },
    "total_pond_area_m2": 159.0,
    "yard": {
        "id": "INFRA-YARD",
        "name": "Sân cỏ nhà ở",
        "center": {"x": -6.8, "z": 49.5},
        "size": {"width": 28.0, "depth": 42.0},
        "rot_y": 0.0,
        "description": "Khuôn viên sân cỏ quanh nhà ở (bố trí theo trục dọc Bắc–Nam).",
    },
    "warehouse": {
        "id": "INFRA-WH",
        "name": "Nhà kho",
        "center": {"x": -10.5, "z": 24.5},
        "size": {"width": 5.0, "depth": 5.6},
        "area_m2": 28,
        "rot_y": 0.0,
        "description": "Nhà kho nhỏ gọn vật tư & máy bơm, bao quanh bởi cây cà phê.",
    },
    "chicken_coop": {
        "id": "INFRA-CHICKEN",
        "name": "Chuồng gà",
        "center": {"x": -7.8, "z": 32.7},
        "size": {"width": 18.0, "depth": 5.8},
        "rot_y": 0.0,
        "description": "Chuồng gà có hàng rào gỗ ở phía Bắc khu nhà ở.",
    },
    "vegetable_bed": {
        "id": "INFRA-VEG",
        "name": "Vườn rau",
        "center": {"x": -7.8, "z": 38.5},
        "size": {"width": 18.0, "depth": 4.2},
        "rot_y": 0.0,
        "description": "Vườn rau sạch sát phía trước chuồng gà.",
    },
    "house": {
        "id": "INFRA-HOUSE",
        "name": "Nhà ở",
        "center": {"x": -5.9, "z": 50.1},
        "size": {"width": 14.2, "depth": 17.0},
        "rot_y": 0.0,
        "description": "Nhà ở gia đình quay mặt tiền ra trục đường chính phía Tây.",
    },
    "flower_bed": {
        "id": "INFRA-FLOWER",
        "name": "Vườn hoa",
        "center": {"x": -8.1, "z": 61.7},
        "size": {"width": 17.4, "depth": 3.8},
        "rot_y": 0.0,
        "description": "Bồn hoa nhiều màu phía Nam nhà ở.",
    },
    "wc": {
        "id": "INFRA-WC",
        "name": "WC",
        "center": {"x": 2.8, "z": 54.6},
        "size": {"width": 3.2, "depth": 3.2},
        "rot_y": 0.0,
        "description": "Nhà vệ sinh phía sau nhà ở (hướng Đông).",
    },
    "well": {
        "id": "INFRA-WELL",
        "name": "Giếng nước",
        "center": {"x": 3.2, "z": 63.0},
        "radius": 2.3,
        "description": "Giếng nước sinh hoạt có mái che phía Đông Nam khuôn viên nhà ở.",
    },
    "main_gate": {
        "id": "INFRA-GATE",
        "name": "Cổng chính",
        "center": {"x": -26.0, "z": 96.0},
        "size": {"width": 8.0, "depth": 2.0},
        "rot_y": 0.0,
        "description": "Cổng sắt nhỏ lối vào chính phía Nam dẫn dọc theo nhà ở & hàng cau lên vườn.",
    },
}

INTERNAL_PATHS = [
    {
        "id": "PATH-GATE-TO-WAREHOUSE",
        "name": "Đường đi Cổng chính",
        "color": "#22c55e",
        "width": 4.0,
        "points_xz": [[-26.0, 110.0], [-26.0, 54.0], [-24.0, 16.0]],
    },
    {
        "id": "PATH-CENTRAL-ARECA",
        "name": "Đường đi giữa (lên Vườn cà trung)",
        "color": "#3b82f6",
        "width": 4.0,
        "points_xz": [[-24.0, 16.0], [-22.0, -6.0], [-22.0, -40.0], [-22.0, -74.0]],
    },
    {
        "id": "PATH-POND-HORIZONTAL",
        "name": "Đường đi ngang dưới Ao 1 & Ao 2",
        "color": "#3b82f6",
        "width": 4.0,
        "points_xz": [[-22.0, -6.0], [10.0, -7.0], [42.0, -9.0], [86.0, -11.0]],
    },
    {
        "id": "PATH-NORTH-RIDGE",
        "name": "Đường đi bên phải Ao 2",
        "color": "#3b82f6",
        "width": 3.6,
        "points_xz": [[24.0, -8.0], [24.0, -40.0], [18.0, -74.0]],
    },
]

# Hai dải cau dọc trục đường chính & cạnh cụm ao:
ARECA_ROW = {
    "id": "ARECA-ROW-01",
    "name": "Hàng cau",
    "count": 14,
    "start_xz": [-27.0, 40.0],
    "end_xz": [-25.0, -4.0],
}

ARECA_EAST_STRIP = {
    "id": "ARECA-ROW-02",
    "name": "Cau dọc ao",
    "count": 7,
    "start_xz": [-25.0, -10.0],
    "end_xz": [-25.0, -48.0],
}

SPECIAL_TREES = [
    {"id": "SP-SW-CIRCLE", "type": "DURIAN", "name": "Cây sầu riêng", "x": -38.0, "z": 46.0, "note": "Cây sầu riêng đánh dấu (*) Khu cà già"},
    {"id": "SP-MW-CIRCLE", "type": "ORANGE", "name": "Cây ăn trái", "x": -65.0, "z": -14.0, "note": "Cây ăn trái đánh dấu (*) phía Tây"},
    {"id": "SP-N1-CIRCLE", "type": "MANGO", "name": "Cây xoài", "x": -18.0, "z": -56.0, "note": "Cây xoài đánh dấu (*) gần đỉnh đồi"},
    {"id": "SP-N2-CIRCLE", "type": "GUAVA", "name": "Cây ổi", "x": -18.0, "z": -74.0, "note": "Cây ổi đánh dấu (*) phía Bắc"},
]

LANDMARKS = [
    {"id": "LM-1", "name": "Cổng Trời View", "x": -114.0, "z": 26.0, "color": "#10b981"},
    {"id": "LM-2", "name": "Cổng trời", "x": -96.0, "z": 72.0, "color": "#94a3b8"},
]

INITIAL_PLOTS = [
    {
        "id": "LOT-CF-GIA",
        "code": "CF-GIA",
        "name": "Khu cà già (31 hàng cà phê)",
        "crop_type": "COFFEE_OLD",
        "variety": "Cà phê Robusta già (trồng lâu năm)",
        "intercrop_variety": "Cây sầu riêng, Cau dọc lối đi & Tiêu xen",
        "area_m2": 10500,
        "planted_year": 2012,
        "tree_count": 1085,
        "intercrop_count": 32,
        "row_count": 31,
        "row_orientation": "HORIZONTAL",
        "row_spacing_m": 3.0,
        "tree_spacing_m": 3.0,
        "status": "HARVESTING",
        "moisture_percent": 65.0,
        "soil_ph": 5.7,
        "elevation_m": 697.0,
        "slope_percent": 11.5,
        "irrigation_mode": "Tưới béc phun mưa gốc từ Ao 1",
        "notes": "Bên trái lối đi chính theo bản phác thảo gồm đúng 31 hàng cà phê chạy ngang, có hàng cau bên trái đường và cây sầu riêng (*).",
        "polygon_xz": [
            [-89.0, 54.0], [-92.0, 24.0], [-92.0, -10.0], [-87.0, -42.0],
            [-73.0, -68.0], [-46.0, -93.0], [-23.0, -100.0], [-23.0, -6.0],
            [-25.0, 16.0], [-28.0, 52.0],
        ],
        "soil_history": [],
    },
    {
        "id": "LOT-CF-TRUNG",
        "code": "CF-TRUNG",
        "name": "Khu cà trung (dưới 10 năm)",
        "crop_type": "COFFEE_MID",
        "variety": "Cà phê Robusta TR4 (trồng dưới 10 năm)",
        "intercrop_variety": "Cây ổi & Cây cam góc Ao 2",
        "area_m2": 8800,
        "planted_year": 2018,
        "tree_count": 880,
        "intercrop_count": 12,
        "row_count": 16,
        "row_orientation": "VERTICAL",
        "row_spacing_m": 3.0,
        "tree_spacing_m": 3.0,
        "status": "HEALTHY",
        "moisture_percent": 69.0,
        "soil_ph": 5.9,
        "elevation_m": 706.0,
        "slope_percent": 14.0,
        "irrigation_mode": "Tưới nhỏ giọt theo đường đồng mức từ Ao 2",
        "notes": "Khu đỉnh đồi phía Bắc, có đường đi chạy dọc giữa lô xuống sát Ao 2 nằm dọc, góc phải có cây cam (*) và cây ổi (*).",
        "polygon_xz": [
            [-21.0, -100.0], [-8.0, -109.0], [24.0, -105.0], [48.0, -86.0],
            [70.0, -56.0], [82.0, -24.0], [85.0, -12.0], [20.0, -10.0],
            [20.0, -36.0], [-21.0, -36.0],
        ],
        "soil_history": [],
    },
    {
        "id": "LOT-CF-NHO",
        "code": "CF-NHO",
        "name": "Khu cà nhỏ (19 hàng cà)",
        "crop_type": "COFFEE_YOUNG",
        "variety": "Cà phê Robusta TRS1 (trồng dưới 6 năm)",
        "intercrop_variety": "Trồng cây cà phê dải trên Kho",
        "area_m2": 9400,
        "planted_year": 2022,
        "tree_count": 760,
        "intercrop_count": 7,
        "row_count": 19,
        "row_orientation": "VERTICAL",
        "row_spacing_m": 3.2,
        "tree_spacing_m": 3.0,
        "status": "NEEDS_CARE",
        "moisture_percent": 52.0,
        "soil_ph": 5.8,
        "elevation_m": 690.0,
        "slope_percent": 9.8,
        "irrigation_mode": "Tưới phun mưa tầm thấp tự chảy từ Ao 1 & Ao 2",
        "notes": "Bên phải Kho và đường đi ngang gồm đúng 19 hàng cà chạy dọc từ trên xuống đường phía Nam.",
        "polygon_xz": [
            [-22.0, -4.0], [86.0, -9.0], [88.0, 18.0], [93.0, 68.0],
            [95.0, 112.0], [40.0, 106.0], [-12.0, 106.0], [-23.0, 108.0],
            [-23.0, 72.0], [7.6, 71.0], [7.6, 28.2], [-21.5, 28.2],
        ],
        "soil_history": [],
    },
]

# Khởi tạo chi tiết từng hàng cây (31 hàng Khu cà già, 16 hàng Khu cà trung, 19 hàng Khu cà nhỏ)
def build_initial_plot_rows():
    rows = []
    # 31 hàng cà phê Khu cà già (mỗi hàng mặc định ~35 cây cà phê, hàng 14 có cây sầu riêng đánh dấu *, 1 số hàng có cau/tiêu)
    for r in range(1, 32):
        coffee = 35
        pepper = 2 if r in (3, 7, 11) else 0
        durian = 1 if r == 14 else (1 if r == 18 else 0)
        areca = 1 if r <= 14 else 0
        note = "Có cây sầu riêng (*)" if r == 14 else ("Có cau dọc đường" if r <= 14 else "")
        rows.append({
            "plot_id": "LOT-CF-GIA",
            "row_number": r,
            "row_label": f"Hàng {r}",
            "coffee_count": coffee,
            "pepper_count": pepper,
            "durian_count": durian,
            "areca_count": areca,
            "other_fruit_count": 0,
            "note": note,
        })

    # 16 hàng Khu cà trung (dưới 10 năm)
    for r in range(1, 17):
        other = 1 if r in (2, 8) else 0
        note = "Gần góc * cây cam" if r == 2 else ("Gần * cây ổi cạnh đường đi" if r == 8 else "")
        rows.append({
            "plot_id": "LOT-CF-TRUNG",
            "row_number": r,
            "row_label": f"Hàng {r}",
            "coffee_count": 55,
            "pepper_count": 0,
            "durian_count": 0,
            "areca_count": 0,
            "other_fruit_count": other,
            "note": note,
        })

    # 19 hàng cà Khu cà nhỏ (chạy dọc phía Đông Nam theo bản phác thảo)
    for r in range(1, 20):
        areca = 1 if r <= 7 else 0
        note = "Dải đầu trên Kho: trồng cây cà phê" if r <= 7 else ""
        rows.append({
            "plot_id": "LOT-CF-NHO",
            "row_number": r,
            "row_label": f"Hàng {r}",
            "coffee_count": 40,
            "pepper_count": 0,
            "durian_count": 0,
            "areca_count": areca,
            "other_fruit_count": 0,
            "note": note,
        })
    return rows


INITIAL_PLOT_ROWS = build_initial_plot_rows()

INITIAL_SUPPLIES = [
    {"id": "SUP-NPK-01", "name": "Phân bón NPK Đầu Trâu 16-16-8+TE", "category": "FERTILIZER", "stock_quantity": 1850.0, "min_threshold": 400.0, "unit": "kg", "unit_price_vnd": 16500},
    {"id": "SUP-KALI-02", "name": "Phân Kali Sunfat (K2SO4) nuôi hạt", "category": "FERTILIZER", "stock_quantity": 920.0, "min_threshold": 250.0, "unit": "kg", "unit_price_vnd": 19500},
    {"id": "SUP-ORG-03", "name": "Phân hữu cơ vi sinh Quế Lâm", "category": "ORGANIC", "stock_quantity": 4200.0, "min_threshold": 1000.0, "unit": "kg", "unit_price_vnd": 5200},
    {"id": "SUP-BIO-04", "name": "Chế phẩm sinh học Trichoderma - Bacillus", "category": "PESTICIDE_BIO", "stock_quantity": 48.0, "min_threshold": 15.0, "unit": "kg", "unit_price_vnd": 135000},
    {"id": "SUP-BVTV-05", "name": "Tinh dầu Neem sinh học đặc trị rệp sáp", "category": "PESTICIDE_BIO", "stock_quantity": 12.0, "min_threshold": 15.0, "unit": "lít", "unit_price_vnd": 245000},
    {"id": "SUP-FUEL-06", "name": "Điện/Nhiên liệu vận hành bơm Ao 1 & Ao 2", "category": "IRRIGATION", "stock_quantity": 650.0, "min_threshold": 150.0, "unit": "giờ bơm", "unit_price_vnd": 42000},
]

# Danh mục Chi phí & Doanh thu mặc định (người dùng có thể tự thêm/sửa/xóa trong tab Danh mục)
INITIAL_CATEGORIES = [
    # Danh mục Chi phí (EXPENSE)
    {"code": "FERTILIZER", "type": "EXPENSE", "name": "Phân bón", "icon": "🌱", "sort_order": 1},
    {"code": "PESTICIDE", "type": "EXPENSE", "name": "Thuốc BVTV / Sinh học", "icon": "🛡️", "sort_order": 2},
    {"code": "LABOR", "type": "EXPENSE", "name": "Thuê nhân công", "icon": "👷", "sort_order": 3},
    {"code": "EQUIPMENT", "type": "EXPENSE", "name": "Ống nước / Vật tư đầu tư", "icon": "🚰", "sort_order": 4},
    {"code": "IRRIGATION", "type": "EXPENSE", "name": "Điện / Nhiên liệu bơm", "icon": "⚡", "sort_order": 5},
    {"code": "OTHER", "type": "EXPENSE", "name": "Chi phí khác", "icon": "🧾", "sort_order": 6},
    # Danh mục Doanh thu / Loại cây (REVENUE)
    {"code": "COFFEE", "type": "REVENUE", "name": "Cà phê", "icon": "☕", "sort_order": 1},
    {"code": "PEPPER", "type": "REVENUE", "name": "Hồ tiêu", "icon": "🌶️", "sort_order": 2},
    {"code": "DURIAN", "type": "REVENUE", "name": "Sầu riêng", "icon": "🌳", "sort_order": 3},
    {"code": "FRUIT_OTHER", "type": "REVENUE", "name": "Cam / Ổi / Khác", "icon": "🍊", "sort_order": 4},
    # Danh mục Đơn vị tính (UNIT)
    {"code": "UNIT_KG", "type": "UNIT", "name": "kg", "icon": "⚖️", "sort_order": 1},
    {"code": "UNIT_YEN", "type": "UNIT", "name": "yến", "icon": "⚖️", "sort_order": 2},
    {"code": "UNIT_TA", "type": "UNIT", "name": "tạ", "icon": "⚖️", "sort_order": 3},
    {"code": "UNIT_TAN", "type": "UNIT", "name": "tấn", "icon": "⚖️", "sort_order": 4},
    {"code": "UNIT_BAO", "type": "UNIT", "name": "bao", "icon": "📦", "sort_order": 5},
    {"code": "UNIT_LIT", "type": "UNIT", "name": "lít", "icon": "💧", "sort_order": 6},
    {"code": "UNIT_CHAI", "type": "UNIT", "name": "chai", "icon": "🧴", "sort_order": 7},
    {"code": "UNIT_GOI", "type": "UNIT", "name": "gói", "icon": "📦", "sort_order": 8},
    {"code": "UNIT_CONG", "type": "UNIT", "name": "công", "icon": "👷", "sort_order": 9},
    {"code": "UNIT_GIO", "type": "UNIT", "name": "giờ", "icon": "⏱️", "sort_order": 10},
    {"code": "UNIT_MET", "type": "UNIT", "name": "mét", "icon": "📏", "sort_order": 11},
    {"code": "UNIT_CAY", "type": "UNIT", "name": "cây", "icon": "🌱", "sort_order": 12},
    {"code": "UNIT_BO", "type": "UNIT", "name": "bộ", "icon": "🧰", "sort_order": 13},
    {"code": "UNIT_DOT", "type": "UNIT", "name": "đợt", "icon": "🔁", "sort_order": 14},
    {"code": "UNIT_CHUYEN", "type": "UNIT", "name": "chuyến", "icon": "🚚", "sort_order": 15},
    {"code": "UNIT_LAN", "type": "UNIT", "name": "lần", "icon": "🔢", "sort_order": 16},
]

# Xóa toàn bộ dữ liệu mẫu doanh thu, chi phí, nhật ký để người dùng nhập mới sạch từ đầu (Vụ 2027)
INITIAL_EXPENSES = []
INITIAL_CARE_LOGS = []
INITIAL_HARVESTS = []
INITIAL_PEST_REPORTS = []
