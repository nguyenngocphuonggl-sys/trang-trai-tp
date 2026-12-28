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
    [-76.5, 68.6], [-89.5, 50.2], [-101.5, 28.4], [-100.0, 10.0],
    [-95.0, -16.4], [-89.5, -43.5], [-82.5, -76.1], [-75.5, -97.1],
    [-66.5, -112.1], [-60.2, -115.8], [-53.0, -117.2], [-36.5, -106.0],
    [-20.2, -95.6], [-1.8, -83.0], [19.0, -68.7], [31.5, -42.3],
    [44.2, -21.5], [42.5, -14.5], [75.5, 45.8], [92.5, 75.1],
    [96.2, 84.9], [62.4, 90.3], [19.1, 97.2], [12.5, 97.8],
    [-4.5, 63.0], [-14.5, 46.5],
]

EXCLUDED_SOLD_ZONE = {
    "id": "ZONE-SOLD",
    "name": "Đất trống đã múc bỏ, đã bán",
    "area_m2": 2500,
    "polygon_xz": [
        [-76.5, 68.6], [-14.5, 46.5], [-4.5, 63.0], [12.5, 97.8],
        [-18.0, 106.0], [-54.0, 102.0], [-63.5, 87.4],
    ],
}

INFRASTRUCTURE_3D = {
    "pond_1": {
        "id": "INFRA-POND-1",
        "name": "Ao 1 (Ao nằm ngang)",
        "center": {"x": -23.5, "z": -29.0},
        "size": {"width": 14.5, "depth": 8.2},
        "real_width_m": 7.0,
        "real_length_m": 12.0,
        "area_m2": 84.0,
        "rot_y": 0.23,
        "capacity_m3": 1150,
        "water_level_percent": 84,
        "description": "Ao chứa nước tưới chính (7 m × 12 m = 84 m²) nằm ngang phía Bắc lối đi ngang (tách hoàn toàn khỏi mặt đường).",
    },
    "pond_2": {
        "id": "INFRA-POND-2",
        "name": "Ao 2 (Ao nằm dọc)",
        "center": {"x": -9.2, "z": -35.2},
        "size": {"width": 7.4, "depth": 13.8},
        "real_width_m": 5.0,
        "real_length_m": 15.0,
        "area_m2": 75.0,
        "rot_y": 0.23,
        "capacity_m3": 1020,
        "water_level_percent": 78,
        "description": "Ao chứa nước bậc trên (5 m × 15 m = 75 m²) nằm dọc ngay sát bên phải Ao 1, thẳng góc song song (tổng 2 ao: 159 m²).",
    },
    "total_pond_area_m2": 159.0,
    "warehouse": {
        "id": "INFRA-WAREHOUSE",
        "name": "Kho",
        "center": {"x": 2.5, "z": 28.5},
        "size": {"width": 12.0, "depth": 11.5},
        "area_m2": 220,
        "description": "Nhà kho vật tư, máy bơm & sân phơi nằm bên phải trục đường cổng chính.",
    },
    "main_gate": {
        "id": "INFRA-GATE",
        "name": "CỔNG",
        "center": {"x": -1.0, "z": 62.0},
        "rot_y": 0.42,
        "description": "Cổng chính dẫn thẳng từ mặt đường phía Nam lên Kho và trục lối đi giữa vườn.",
    },
}

INTERNAL_PATHS = [
    {
        "id": "PATH-GATE",
        "name": "Lối đi cổng chính",
        "color": "#22c55e",
        "width": 4.2,
        "points_xz": [[15.0, 97.0], [6.5, 78.5], [-1.0, 62.0], [-6.5, 45.0], [-8.5, 31.0]],
    },
    {
        "id": "PATH-CENTRAL-ARECA",
        "name": "Lối đi chính (dọc hàng cau)",
        "color": "#3b82f6",
        "border_color": "#ef4444",
        "width": 4.0,
        "points_xz": [[-8.5, 31.0], [-9.5, 25.0], [-14.5, 11.0], [-19.5, -2.5], [-24.5, -14.5]],
    },
    {
        "id": "PATH-POND-HORIZONTAL",
        "name": "Lối đi ngang qua Ao 1",
        "color": "#3b82f6",
        "width": 3.8,
        "points_xz": [[-24.5, -14.5], [-7.0, -18.5], [13.5, -23.5], [42.5, -29.0]],
    },
    {
        "id": "PATH-NORTH-RIDGE",
        "name": "Đường đi dọc Khu cà trung",
        "color": "#3b82f6",
        "width": 3.8,
        "points_xz": [[13.5, -23.5], [4.0, -43.0], [-14.5, -68.5], [-34.0, -93.5], [-52.0, -114.5]],
    },
    {
        "id": "PATH-NW-BORDER",
        "name": "Lối đi ranh Tây Bắc (giữa cà già & cà trung)",
        "color": "#3b82f6",
        "border_color": "#ef4444",
        "width": 3.4,
        "points_xz": [[-24.5, -14.5], [-34.6, -21.0], [-41.8, -32.2], [-49.5, -42.5], [-56.5, -51.5]],
    },
]

# Hai dải cau tách hẳn khỏi lòng đường chính (không chắn lối đi):
ARECA_ROW = {
    "id": "ARECA-ROW-01",
    "name": "Trồng cau (bên trái lối đi chính)",
    "count": 12,
    "start_xz": [-16.2, 22.0],
    "end_xz": [-30.0, -12.0],
}

ARECA_EAST_STRIP = {
    "id": "ARECA-ROW-02",
    "name": "Trồng cau cà phê (bên phải trên Kho)",
    "count": 7,
    "start_xz": [-3.0, 17.5],
    "end_xz": [-12.0, -9.5],
}

SPECIAL_TREES = [
    {"id": "SP-ORANGE", "type": "ORANGE", "name": "Cây cam", "x": -5.8, "z": -22.6, "note": "Cây cam đánh dấu (*) nằm ngay dưới Ao 2 (giữa Ao 2 và lối đi ngang)"},
    {"id": "SP-GUAVA", "type": "GUAVA", "name": "Cây ổi", "x": 11.8, "z": -36.5, "note": "Cây ổi đánh dấu (*) sát bên phải đường đi lên Khu cà trung, ngang với Ao 2"},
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
            [-75.5, 65.5], [-87.5, 49.0], [-98.5, 28.0], [-97.0, 10.0],
            [-92.0, -16.0], [-86.5, -42.5], [-79.5, -72.0], [-61.5, -54.0],
            [-49.5, -43.5], [-36.5, -26.5], [-30.5, -14.0], [-16.8, 22.0],
            [-17.8, 45.0],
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
            [-79.5, -75.0], [-73.0, -95.0], [-65.0, -110.0], [-59.5, -113.5],
            [-53.0, -114.5], [-36.5, -103.5], [-20.5, -93.0], [-2.5, -80.5],
            [17.0, -67.0], [29.5, -42.5], [39.0, -30.5], [16.5, -26.5],
            [11.5, -23.0], [-2.5, -21.5], [-7.5, -44.5], [-16.0, -46.5],
            [-32.0, -32.5], [-43.0, -42.0], [-49.5, -43.5], [-61.5, -54.0],
            [-79.5, -72.0],
        ],
        "soil_history": [],
    },
    {
        "id": "LOT-CF-NHO",
        "code": "CF-NHO",
        "name": "Khu cà nhỏ (19 hàng cà)",
        "crop_type": "COFFEE_YOUNG",
        "variety": "Cà phê Robusta TRS1 (trồng dưới 6 năm)",
        "intercrop_variety": "Trồng cau cà phê dải trên Kho",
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
            [-11.5, -11.5], [40.0, -24.0], [41.5, -13.5], [73.5, 45.5],
            [89.5, 74.0], [92.5, 82.8], [61.5, 87.8], [18.5, 94.0],
            [5.0, 62.0], [13.5, 31.0], [-3.0, 18.0],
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
        note = "Dải đầu trên Kho: trồng cau cà phê" if r <= 7 else ""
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
