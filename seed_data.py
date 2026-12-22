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

MAP_VERSION = "v3.0_season_2027"

FARM_META = {
    "name": "Trang Trại Cà Phê Đồi Dốc Đắk Nông",
    "owner": "Ban Quản Lý Trang Trại",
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
        "center": {"x": -16.0, "z": -23.0},
        "size": {"width": 22.0, "depth": 11.5},
        "rot_y": 0.24,
        "capacity_m3": 1150,
        "water_level_percent": 84,
        "description": "Ao chứa nước tưới chính nằm ngang ngay sát phía Bắc lối đi ngang.",
    },
    "pond_2": {
        "id": "INFRA-POND-2",
        "name": "Ao 2 (Ao nằm dọc)",
        "center": {"x": 2.5, "z": -36.5},
        "size": {"width": 11.5, "depth": 18.5},
        "rot_y": 0.44,
        "capacity_m3": 1020,
        "water_level_percent": 78,
        "description": "Ao chứa nước bậc trên nằm dọc theo trục lối đi lên Khu cà trung, cấp nước tự chảy.",
    },
    "warehouse": {
        "id": "INFRA-WAREHOUSE",
        "name": "Kho",
        "center": {"x": 0.5, "z": 28.0},
        "size": {"width": 15.0, "depth": 14.0},
        "area_m2": 220,
        "description": "Nhà kho vật tư, máy bơm & sân phơi nằm phía Bắc Cổng chính.",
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
        "points_xz": [[-9.5, 25.0], [-14.5, 11.0], [-19.5, -2.5], [-24.5, -14.5]],
    },
    {
        "id": "PATH-POND-HORIZONTAL",
        "name": "Lối đi ngang qua Ao 1",
        "color": "#3b82f6",
        "width": 3.8,
        "points_xz": [[-26.0, -13.0], [-7.0, -17.5], [15.0, -23.0], [42.5, -29.0]],
    },
    {
        "id": "PATH-NORTH-RIDGE",
        "name": "Đường đi dọc Khu cà trung",
        "color": "#3b82f6",
        "width": 3.8,
        "points_xz": [[10.0, -31.5], [-3.5, -49.5], [-21.0, -72.0], [-39.0, -94.0], [-55.0, -113.5]],
    },
]

# Hai dải cau theo bản phác thảo giấy:
# - Bên trái lối đi chính: "trồng cau"
# - Bên phải phía trên Kho: "trồng cau cà phê"
ARECA_ROW = {
    "id": "ARECA-ROW-01",
    "name": "Trồng cau (bên trái lối đi chính)",
    "count": 14,
    "start_xz": [-14.0, 23.0],
    "end_xz": [-28.5, -12.5],
}

ARECA_EAST_STRIP = {
    "id": "ARECA-ROW-02",
    "name": "Trồng cau cà phê (bên phải trên Kho)",
    "count": 7,
    "start_xz": [-4.5, 19.5],
    "end_xz": [-14.5, -8.5],
}

# Các cây đặc biệt đánh dấu dấu * trên bản phác thảo giấy
SPECIAL_TREES = [
    {"id": "SP-DURIAN", "type": "DURIAN", "name": "Cây sầu riêng", "x": -56.0, "z": 12.0, "note": "Cây sầu riêng đánh dấu (*) trong khu 31 hàng cà phê"},
    {"id": "SP-ORANGE", "type": "ORANGE", "name": "Cây cam", "x": 11.5, "z": -28.0, "note": "Cây cam đánh dấu (*) ngay góc Ao 2 & đường đi lên"},
    {"id": "SP-GUAVA", "type": "GUAVA", "name": "Cây ổi", "x": 14.5, "z": -48.0, "note": "Cây ổi đánh dấu (*) bên phải đường đi lên Khu cà trung"},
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
        "status": "HARVESTING",
        "moisture_percent": 65.0,
        "soil_ph": 5.7,
        "elevation_m": 697.0,
        "slope_percent": 11.5,
        "irrigation_mode": "Tưới béc phun mưa gốc từ Ao 1",
        "notes": "Bên trái lối đi chính theo bản phác thảo gồm đúng 31 hàng cà phê chạy ngang, có hàng cau bên trái đường và cây sầu riêng (*).",
        "polygon_xz": [
            [-75.5, 65.5], [-87.5, 49.0], [-98.5, 28.0], [-97.0, 10.0],
            [-92.0, -16.0], [-86.5, -42.5], [-79.5, -72.0], [-33.5, -24.5],
            [-27.5, -13.5], [-14.5, 23.0], [-16.0, 44.5],
        ],
        "soil_history": [
            {"date": "2027-01-12", "action": "Dự kiến bón vôi Dolomite & phân chuồng ủ Trichoderma đầu vụ 2027", "soil_ph_after": 5.8, "cost_vnd": 8200000},
        ],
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
            [17.0, -67.0], [29.5, -42.5], [39.0, -30.5], [11.0, -25.0],
            [-3.5, -44.5], [-28.5, -29.5],
        ],
        "soil_history": [
            {"date": "2027-01-18", "action": "Bổ sung hữu cơ vi sinh giữ ẩm sườn đỉnh đồi đầu vụ 2027", "soil_ph_after": 5.9, "cost_vnd": 7000000},
        ],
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
        "status": "NEEDS_CARE",
        "moisture_percent": 52.0,
        "soil_ph": 5.8,
        "elevation_m": 690.0,
        "slope_percent": 9.8,
        "irrigation_mode": "Tưới phun mưa tầm thấp tự chảy từ Ao 1 & Ao 2",
        "notes": "Bên phải Kho và đường đi ngang gồm đúng 19 hàng cà chạy dọc từ trên xuống đường phía Nam.",
        "polygon_xz": [
            [-14.5, -11.0], [40.0, -23.0], [41.5, -13.5], [73.5, 45.5],
            [89.5, 74.0], [92.5, 82.8], [61.5, 87.8], [18.5, 94.0],
            [3.5, 62.0], [11.0, 31.0], [-6.5, 19.0],
        ],
        "soil_history": [
            {"date": "2027-01-22", "action": "Vét bồn giữ nước quanh gốc cà non trên sườn dốc Đông Nam", "soil_ph_after": 5.8, "cost_vnd": 5200000},
        ],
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

# Chi phí mua vào tách bạch rõ theo từng loại cây (Cà phê / Tiêu / Sầu riêng / Dùng chung toàn trang trại) - Mùa vụ 2027
INITIAL_EXPENSES = [
    {
        "id": "EXP-20270108-01",
        "season": "2027",
        "expense_date": "2027-01-08",
        "target_scope": "COFFEE",
        "plot_id": "LOT-CF-GIA",
        "category": "FERTILIZER",
        "item_name": "Mua phân NPK 16-16-8+TE bón riêng cho cà phê",
        "quantity": 1200.0,
        "unit": "kg",
        "unit_price_vnd": 16500,
        "total_amount_vnd": 19800000,
        "note": "Đợt bón phục hồi sau thu hoạch đầu năm 2027",
    },
    {
        "id": "EXP-20270114-02",
        "season": "2027",
        "expense_date": "2027-01-14",
        "target_scope": "PEPPER",
        "plot_id": "LOT-CF-GIA",
        "category": "FERTILIZER",
        "item_name": "Phân hữu cơ vi sinh & Trichoderma riêng cho tiêu",
        "quantity": 150.0,
        "unit": "kg",
        "unit_price_vnd": 12000,
        "total_amount_vnd": 1800000,
        "note": "Bổ sung dinh dưỡng và phòng tuyến trùng gốc tiêu",
    },
    {
        "id": "EXP-20270120-03",
        "season": "2027",
        "expense_date": "2027-01-20",
        "target_scope": "DURIAN",
        "plot_id": "LOT-CF-GIA",
        "category": "PESTICIDE",
        "item_name": "Phân bón lá & thuốc sinh học dưỡng bông sầu riêng",
        "quantity": 6.0,
        "unit": "bộ",
        "unit_price_vnd": 450000,
        "total_amount_vnd": 2700000,
        "note": "Dùng cho các cây sầu riêng xen trong khu 31 hàng",
    },
    {
        "id": "EXP-20270125-04",
        "season": "2027",
        "expense_date": "2027-01-25",
        "target_scope": "WHOLE_FARM",
        "plot_id": None,
        "category": "EQUIPMENT",
        "item_name": "Mua ống tưới HDPE & van khóa đầu tư chung cả vườn",
        "quantity": 350.0,
        "unit": "mét",
        "unit_price_vnd": 28000,
        "total_amount_vnd": 9800000,
        "note": "Đầu tư đường ống cấp nước từ Ao 1 & Ao 2 đi toàn trang trại",
    },
    {
        "id": "EXP-20270202-05",
        "season": "2027",
        "expense_date": "2027-02-02",
        "target_scope": "COFFEE",
        "plot_id": None,
        "category": "LABOR",
        "item_name": "Thuê nhân công tỉa cành, tạo tán cà phê toàn vườn",
        "quantity": 18.0,
        "unit": "công",
        "unit_price_vnd": 320000,
        "total_amount_vnd": 5760000,
        "note": "Ưu tiên khu 31 hàng cà già & 19 hàng cà nhỏ",
    },
    {
        "id": "EXP-20270210-06",
        "season": "2027",
        "expense_date": "2027-02-10",
        "target_scope": "WHOLE_FARM",
        "plot_id": None,
        "category": "IRRIGATION",
        "item_name": "Tiền điện bơm tưới nước đợt 1 cả trang trại",
        "quantity": 1.0,
        "unit": "đợt",
        "unit_price_vnd": 3400000,
        "total_amount_vnd": 3400000,
        "note": "Bơm từ Ao 1 & Ao 2 lên các sườn đồi",
    },
]

INITIAL_CARE_LOGS = [
    {
        "id": "LOG-20270115-01",
        "plot_id": "LOT-CF-GIA",
        "season": "2027",
        "log_date": "2027-01-15",
        "activity_type": "PRUNING",
        "title": "Tỉa cành khô & vệ sinh 31 hàng cà phê sau thu hoạch",
        "supply_id": None,
        "supply_qty": 0,
        "supply_cost_vnd": 0,
        "labor_cost_vnd": 2600000,
        "total_cost_vnd": 2600000,
        "performer": "Tổ canh tác 1",
        "notes": "Mở rộng thông thoáng lối đi dọc hàng cau.",
    },
    {
        "id": "LOG-20270128-02",
        "plot_id": "LOT-CF-TRUNG",
        "season": "2027",
        "log_date": "2027-01-28",
        "activity_type": "IRRIGATION",
        "title": "Tưới giữ ẩm mùa khô đợt 1 từ Ao 2 nằm dọc",
        "supply_id": "SUP-FUEL-06",
        "supply_qty": 22.0,
        "supply_cost_vnd": 924000,
        "labor_cost_vnd": 600000,
        "total_cost_vnd": 1524000,
        "performer": "Kỹ thuật viên Minh",
        "notes": "Tưới đều hai bên đường đi dọc Khu cà trung.",
    },
    {
        "id": "LOG-20270205-03",
        "plot_id": "LOT-CF-NHO",
        "season": "2027",
        "log_date": "2027-02-05",
        "activity_type": "FERTILIZING",
        "title": "Bón thúc đầu vụ cho 19 hàng cà nhỏ",
        "supply_id": "SUP-NPK-01",
        "supply_qty": 180.0,
        "supply_cost_vnd": 2970000,
        "labor_cost_vnd": 950000,
        "total_cost_vnd": 3920000,
        "performer": "Tổ canh tác 2",
        "notes": "Bón theo rãnh chống rửa trôi trên sườn dốc.",
    },
]

# Dự kiến / Ghi nhận thu hoạch mùa vụ 2027 (hiển thị rõ theo TẤN và ĐƠN GIÁ BÁN từng loại)
INITIAL_HARVESTS = [
    {
        "id": "HARV-20271120-01",
        "plot_id": "LOT-CF-GIA",
        "season": "2027",
        "harvest_date": "2027-11-20",
        "crop_category": "COFFEE",
        "product_form": "Cà phê nhân xô (từ 31 hàng cà già)",
        "fresh_weight_kg": 18500.0,
        "dry_weight_kg": 4200.0,     # 4.2 tấn nhân
        "unit_price_vnd": 120000,    # 120.000 ₫/kg
        "revenue_vnd": 504000000,
        "quality_note": "4,20 tấn nhân • Cà già hạt nặng, quả chín 95%",
    },
    {
        "id": "HARV-20271128-02",
        "plot_id": "LOT-CF-TRUNG",
        "season": "2027",
        "harvest_date": "2027-11-28",
        "crop_category": "COFFEE",
        "product_form": "Cà phê nhân xô (Khu cà trung)",
        "fresh_weight_kg": 14000.0,
        "dry_weight_kg": 3200.0,     # 3.2 tấn nhân
        "unit_price_vnd": 119000,
        "revenue_vnd": 380800000,
        "quality_note": "3,20 tấn nhân • Sàng 18 đều đẹp",
    },
    {
        "id": "HARV-20271205-03",
        "plot_id": "LOT-CF-NHO",
        "season": "2027",
        "harvest_date": "2027-12-05",
        "crop_category": "COFFEE",
        "product_form": "Cà phê nhân xô (19 hàng cà nhỏ)",
        "fresh_weight_kg": 7900.0,
        "dry_weight_kg": 1800.0,     # 1.8 tấn nhân
        "unit_price_vnd": 118000,
        "revenue_vnd": 212400000,
        "quality_note": "1,80 tấn nhân • Thu hoạch năm thứ 5",
    },
    {
        "id": "HARV-20270315-04",
        "plot_id": "LOT-CF-GIA",
        "season": "2027",
        "harvest_date": "2027-03-15",
        "crop_category": "PEPPER",
        "product_form": "Hồ tiêu đen khô",
        "fresh_weight_kg": 480.0,
        "dry_weight_kg": 160.0,      # 0.16 tấn tiêu khô
        "unit_price_vnd": 148000,
        "revenue_vnd": 23680000,
        "quality_note": "0,16 tấn tiêu khô • Hạt chắc cay thơm",
    },
    {
        "id": "HARV-20270710-05",
        "plot_id": "LOT-CF-GIA",
        "season": "2027",
        "harvest_date": "2027-07-10",
        "crop_category": "DURIAN",
        "product_form": "Sầu riêng tươi loại 1",
        "fresh_weight_kg": 450.0,
        "dry_weight_kg": 450.0,      # 0.45 tấn sầu riêng tươi
        "unit_price_vnd": 75000,
        "revenue_vnd": 33750000,
        "quality_note": "0,45 tấn sầu riêng • Trái đẹp đều cơm",
    },
]

INITIAL_PEST_REPORTS = [
    {
        "id": "PEST-20270212-01",
        "plot_id": "LOT-CF-GIA",
        "season": "2027",
        "report_date": "2027-02-12",
        "pest_name": "Rệp sáp chùm quả nhẹ gần hàng cau",
        "severity": "LOW",
        "affected_trees": 8,
        "status": "RESOLVED",
        "treatment_plan": "Phun tinh dầu Neem sinh học & cắt tỉa cành khuất tán.",
    },
]
