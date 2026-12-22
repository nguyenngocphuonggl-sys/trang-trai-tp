# -*- coding: utf-8 -*-
"""
Backend FastAPI + SQLite + Snapshot Version Engine
Hệ Thống Quản Lý Trang Trại Thông Minh 3D (Cà phê - Hồ tiêu - Xen canh)
Chạy trên cổng độc lập: http://127.0.0.1:8686
"""

import json
import os
import re
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional

import uvicorn
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from seed_data import (
    ACTIVE_BOUNDARY_XZ,
    ARECA_ROW,
    BOUNDARY_VERTICES_27,
    EXCLUDED_SOLD_ZONE,
    FARM_META,
    INFRASTRUCTURE_3D,
    INITIAL_CARE_LOGS,
    INITIAL_HARVESTS,
    INITIAL_PEST_REPORTS,
    INITIAL_PLOTS,
    INITIAL_SUPPLIES,
    INTERNAL_PATHS,
    LANDMARKS,
    MAP_VERSION,
    TERRAIN_CONFIG,
)

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
SNAPSHOT_DIR = BASE_DIR / "snapshots"
STATIC_DIR = BASE_DIR / "static"
DB_PATH = DATA_DIR / "farm_management.db"
CHANGELOG_PATH = BASE_DIR / "CHANGELOG.md"
AGENTS_PATH = BASE_DIR / "AGENTS.md"

DATA_DIR.mkdir(parents=True, exist_ok=True)
SNAPSHOT_DIR.mkdir(parents=True, exist_ok=True)
STATIC_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(
    title="Hệ Thống Quản Lý Trang Trại Thông Minh 3D",
    version="1.0.0",
    description="AgriTech 3D Digital Twin & Farm ERP cho Cà phê, Hồ tiêu và Cây xen canh",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@contextmanager
def get_db():
    conn = sqlite3.connect(str(DB_PATH))
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON;")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def row_to_dict(row: sqlite3.Row) -> Dict[str, Any]:
    return dict(row) if row is not None else {}


def init_database() -> None:
    with get_db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS plots (
                id TEXT PRIMARY KEY,
                code TEXT NOT NULL,
                name TEXT NOT NULL,
                crop_type TEXT NOT NULL,
                variety TEXT NOT NULL,
                intercrop_variety TEXT DEFAULT '',
                area_m2 REAL NOT NULL,
                planted_year INTEGER NOT NULL,
                tree_count INTEGER NOT NULL,
                intercrop_count INTEGER DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'HEALTHY',
                moisture_percent REAL DEFAULT 65.0,
                soil_ph REAL DEFAULT 5.8,
                elevation_m REAL DEFAULT 695.0,
                slope_percent REAL DEFAULT 11.0,
                irrigation_mode TEXT DEFAULT '',
                notes TEXT DEFAULT '',
                polygon_xz_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS soil_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plot_id TEXT NOT NULL,
                action_date TEXT NOT NULL,
                action TEXT NOT NULL,
                soil_ph_after REAL DEFAULT 5.8,
                cost_vnd REAL DEFAULT 0,
                FOREIGN KEY (plot_id) REFERENCES plots(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS supplies (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                category TEXT NOT NULL,
                stock_quantity REAL NOT NULL DEFAULT 0,
                min_threshold REAL NOT NULL DEFAULT 0,
                unit TEXT NOT NULL,
                unit_price_vnd REAL NOT NULL DEFAULT 0
            );

            CREATE TABLE IF NOT EXISTS care_logs (
                id TEXT PRIMARY KEY,
                plot_id TEXT NOT NULL,
                season TEXT NOT NULL,
                log_date TEXT NOT NULL,
                activity_type TEXT NOT NULL,
                title TEXT NOT NULL,
                supply_id TEXT,
                supply_qty REAL DEFAULT 0,
                supply_cost_vnd REAL DEFAULT 0,
                labor_cost_vnd REAL DEFAULT 0,
                total_cost_vnd REAL DEFAULT 0,
                performer TEXT DEFAULT '',
                notes TEXT DEFAULT '',
                FOREIGN KEY (plot_id) REFERENCES plots(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS harvests (
                id TEXT PRIMARY KEY,
                plot_id TEXT NOT NULL,
                season TEXT NOT NULL,
                harvest_date TEXT NOT NULL,
                crop_category TEXT NOT NULL,
                product_form TEXT DEFAULT '',
                fresh_weight_kg REAL NOT NULL DEFAULT 0,
                dry_weight_kg REAL NOT NULL DEFAULT 0,
                unit_price_vnd REAL NOT NULL DEFAULT 0,
                revenue_vnd REAL NOT NULL DEFAULT 0,
                quality_note TEXT DEFAULT '',
                FOREIGN KEY (plot_id) REFERENCES plots(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS pest_reports (
                id TEXT PRIMARY KEY,
                plot_id TEXT NOT NULL,
                season TEXT NOT NULL,
                report_date TEXT NOT NULL,
                pest_name TEXT NOT NULL,
                severity TEXT NOT NULL DEFAULT 'MEDIUM',
                affected_trees INTEGER DEFAULT 0,
                status TEXT NOT NULL DEFAULT 'OPEN',
                treatment_plan TEXT DEFAULT '',
                FOREIGN KEY (plot_id) REFERENCES plots(id) ON DELETE CASCADE
            );

            CREATE TABLE IF NOT EXISTS snapshots (
                id TEXT PRIMARY KEY,
                version_tag TEXT NOT NULL,
                period_code TEXT NOT NULL,
                created_at TEXT NOT NULL,
                note TEXT DEFAULT '',
                filename TEXT NOT NULL,
                summary_json TEXT DEFAULT '{}'
            );
            """
        )

        # Đảm bảo cột elevation_m và slope_percent tồn tại nếu DB cũ từ v1.x
        plot_cols = {r["name"] for r in conn.execute("PRAGMA table_info(plots)").fetchall()}
        if "elevation_m" not in plot_cols:
            conn.execute("ALTER TABLE plots ADD COLUMN elevation_m REAL DEFAULT 695.0;")
        if "slope_percent" not in plot_cols:
            conn.execute("ALTER TABLE plots ADD COLUMN slope_percent REAL DEFAULT 11.0;")

        existing_ids = {r["id"] for r in conn.execute("SELECT id FROM plots").fetchall()}
        if not existing_ids:
            seed_initial_data(conn)
        elif "LOT-CF-01" in existing_ids and "LOT-CF-GIA" not in existing_ids:
            # Tự động nâng cấp từ bản đồ mẫu v1.x (5 lô) lên bản đồ vẽ tay v2.0 (đồi dốc, 3 khu cà, 2 ao, hàng cau)
            conn.execute("DELETE FROM soil_history")
            conn.execute("DELETE FROM care_logs")
            conn.execute("DELETE FROM harvests")
            conn.execute("DELETE FROM pest_reports")
            conn.execute("DELETE FROM supplies")
            conn.execute("DELETE FROM plots")
            seed_initial_data(conn, snapshot_tag="v2.0_2026-12-22_hillside", snapshot_note="Cập nhật bản đồ vẽ tay thực địa v2.0 (đồi dốc, 3 khu cà, Ao 1 ngang, Ao 2 dọc, hàng cau, cổng chính & đất đã bán)", update_changelog=True)


def seed_initial_data(
    conn: sqlite3.Connection,
    snapshot_tag: str = "v2.0_2026-12-22_hillside",
    snapshot_note: str = "Khởi tạo dữ liệu nền trang trại đồi dốc v2.0 (bản đồ vẽ tay thực địa)",
    update_changelog: bool = False,
) -> None:
    for p in INITIAL_PLOTS:
        conn.execute(
            """
            INSERT INTO plots (
                id, code, name, crop_type, variety, intercrop_variety,
                area_m2, planted_year, tree_count, intercrop_count,
                status, moisture_percent, soil_ph, elevation_m, slope_percent,
                irrigation_mode, notes, polygon_xz_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                p["id"],
                p["code"],
                p["name"],
                p["crop_type"],
                p["variety"],
                p.get("intercrop_variety", ""),
                p["area_m2"],
                p["planted_year"],
                p["tree_count"],
                p.get("intercrop_count", 0),
                p["status"],
                p["moisture_percent"],
                p["soil_ph"],
                p.get("elevation_m", 695.0),
                p.get("slope_percent", 11.0),
                p.get("irrigation_mode", ""),
                p.get("notes", ""),
                json.dumps(p["polygon_xz"], ensure_ascii=False),
            ),
        )
        for sh in p.get("soil_history", []):
            conn.execute(
                """
                INSERT INTO soil_history (plot_id, action_date, action, soil_ph_after, cost_vnd)
                VALUES (?, ?, ?, ?, ?)
                """,
                (p["id"], sh["date"], sh["action"], sh["soil_ph_after"], sh.get("cost_vnd", 0)),
            )

    for s in INITIAL_SUPPLIES:
        conn.execute(
            """
            INSERT INTO supplies (id, name, category, stock_quantity, min_threshold, unit, unit_price_vnd)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                s["id"],
                s["name"],
                s["category"],
                s["stock_quantity"],
                s["min_threshold"],
                s["unit"],
                s["unit_price_vnd"],
            ),
        )

    for log in INITIAL_CARE_LOGS:
        conn.execute(
            """
            INSERT INTO care_logs (
                id, plot_id, season, log_date, activity_type, title,
                supply_id, supply_qty, supply_cost_vnd, labor_cost_vnd,
                total_cost_vnd, performer, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                log["id"],
                log["plot_id"],
                log["season"],
                log["log_date"],
                log["activity_type"],
                log["title"],
                log["supply_id"],
                log["supply_qty"],
                log["supply_cost_vnd"],
                log["labor_cost_vnd"],
                log["total_cost_vnd"],
                log["performer"],
                log["notes"],
            ),
        )

    for h in INITIAL_HARVESTS:
        conn.execute(
            """
            INSERT INTO harvests (
                id, plot_id, season, harvest_date, crop_category, product_form,
                fresh_weight_kg, dry_weight_kg, unit_price_vnd, revenue_vnd, quality_note
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                h["id"],
                h["plot_id"],
                h["season"],
                h["harvest_date"],
                h["crop_category"],
                h["product_form"],
                h["fresh_weight_kg"],
                h["dry_weight_kg"],
                h["unit_price_vnd"],
                h["revenue_vnd"],
                h["quality_note"],
            ),
        )

    for pr in INITIAL_PEST_REPORTS:
        conn.execute(
            """
            INSERT INTO pest_reports (
                id, plot_id, season, report_date, pest_name,
                severity, affected_trees, status, treatment_plan
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                pr["id"],
                pr["plot_id"],
                pr["season"],
                pr["report_date"],
                pr["pest_name"],
                pr["severity"],
                pr["affected_trees"],
                pr["status"],
                pr["treatment_plan"],
            ),
        )

    # Tạo bản Snapshot nền v2.0 ngay khi khởi tạo / nâng cấp
    export_snapshot_internal(
        conn,
        version_tag=snapshot_tag,
        period_code="2026_12",
        note=snapshot_note,
        update_changelog=update_changelog,
    )


def build_raw_dump(conn: sqlite3.Connection) -> Dict[str, Any]:
    plots = [row_to_dict(r) for r in conn.execute("SELECT * FROM plots ORDER BY id").fetchall()]
    soil_history = [row_to_dict(r) for r in conn.execute("SELECT * FROM soil_history ORDER BY action_date DESC, id DESC").fetchall()]
    supplies = [row_to_dict(r) for r in conn.execute("SELECT * FROM supplies ORDER BY id").fetchall()]
    care_logs = [row_to_dict(r) for r in conn.execute("SELECT * FROM care_logs ORDER BY log_date DESC, id DESC").fetchall()]
    harvests = [row_to_dict(r) for r in conn.execute("SELECT * FROM harvests ORDER BY harvest_date DESC, id DESC").fetchall()]
    pest_reports = [row_to_dict(r) for r in conn.execute("SELECT * FROM pest_reports ORDER BY report_date DESC, id DESC").fetchall()]
    return {
        "map_version": MAP_VERSION,
        "farm_meta": FARM_META,
        "terrain_config": TERRAIN_CONFIG,
        "boundary_vertices_27": BOUNDARY_VERTICES_27,
        "active_boundary_xz": ACTIVE_BOUNDARY_XZ,
        "excluded_sold_zone": EXCLUDED_SOLD_ZONE,
        "infrastructure_3d": INFRASTRUCTURE_3D,
        "internal_paths": INTERNAL_PATHS,
        "areca_row": ARECA_ROW,
        "landmarks": LANDMARKS,
        "plots": plots,
        "soil_history": soil_history,
        "supplies": supplies,
        "care_logs": care_logs,
        "harvests": harvests,
        "pest_reports": pest_reports,
    }


def append_snapshot_to_changelog(version_tag: str, period_code: str, note: str, created_at: str) -> None:
    if not CHANGELOG_PATH.exists():
        return
    content = CHANGELOG_PATH.read_text(encoding="utf-8")
    entry_line = f"- `{version_tag}` (`Kỳ {period_code}` | `{created_at}`) — {note}"
    marker = "<!-- SNAPSHOT_HISTORY_START -->"
    if marker in content:
        parts = content.split(marker, 1)
        content = parts[0] + marker + "\n" + entry_line + parts[1]
    else:
        content = content.rstrip() + f"\n\n{entry_line}\n"
    CHANGELOG_PATH.write_text(content, encoding="utf-8")


def export_snapshot_internal(
    conn: sqlite3.Connection,
    version_tag: str,
    period_code: str,
    note: str,
    update_changelog: bool = True,
) -> Dict[str, Any]:
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    dump_data = build_raw_dump(conn)
    summary = {
        "plots_count": len(dump_data["plots"]),
        "care_logs_count": len(dump_data["care_logs"]),
        "harvests_count": len(dump_data["harvests"]),
        "supplies_count": len(dump_data["supplies"]),
        "open_pests": sum(1 for p in dump_data["pest_reports"] if p["status"] == "OPEN"),
        "total_revenue_vnd": sum(float(h["revenue_vnd"] or 0) for h in dump_data["harvests"]),
        "total_cost_vnd": sum(float(c["total_cost_vnd"] or 0) for c in dump_data["care_logs"]),
    }

    safe_tag = re.sub(r"[^a-zA-Z0-9._-]", "_", version_tag)
    filename = f"{safe_tag}.json"
    filepath = SNAPSHOT_DIR / filename

    payload = {
        "snapshot_meta": {
            "version_tag": version_tag,
            "period_code": period_code,
            "created_at": now_str,
            "note": note,
            "summary": summary,
        },
        "data": dump_data,
    }
    filepath.write_text(json.dumps(payload, ensure_ascii=False, indent=2), encoding="utf-8")

    snap_id = f"SNAP-{datetime.now().strftime('%Y%m%d%H%M%S')}-{safe_tag}"
    conn.execute(
        """
        INSERT INTO snapshots (id, version_tag, period_code, created_at, note, filename, summary_json)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (snap_id, version_tag, period_code, now_str, note, filename, json.dumps(summary, ensure_ascii=False)),
    )

    if update_changelog:
        append_snapshot_to_changelog(version_tag, period_code, note, now_str)

    return {
        "id": snap_id,
        "version_tag": version_tag,
        "period_code": period_code,
        "created_at": now_str,
        "note": note,
        "filename": filename,
        "summary": summary,
    }


# ==========================
# PYDANTIC SCHEMAS
# ==========================

class PlotUpdateModel(BaseModel):
    name: str
    variety: str
    intercrop_variety: Optional[str] = ""
    area_m2: float = Field(gt=0)
    planted_year: int = Field(ge=1990, le=2035)
    tree_count: int = Field(ge=0)
    intercrop_count: int = Field(default=0, ge=0)
    status: str
    moisture_percent: float = Field(ge=0, le=100)
    soil_ph: float = Field(ge=3.0, le=9.0)
    irrigation_mode: Optional[str] = ""
    notes: Optional[str] = ""


class SoilImprovementCreate(BaseModel):
    action_date: str
    action: str
    soil_ph_after: float = Field(ge=3.0, le=9.0)
    cost_vnd: float = Field(default=0, ge=0)


class CareLogCreate(BaseModel):
    plot_id: str
    season: str = "2026-2027"
    log_date: str
    activity_type: str
    title: str
    supply_id: Optional[str] = None
    supply_qty: float = Field(default=0, ge=0)
    labor_cost_vnd: float = Field(default=0, ge=0)
    performer: Optional[str] = "Đội kỹ thuật trang trại"
    notes: Optional[str] = ""
    update_plot_status: Optional[str] = None


class SupplyCreateOrUpdate(BaseModel):
    name: str
    category: str
    stock_quantity: float = Field(ge=0)
    min_threshold: float = Field(ge=0)
    unit: str
    unit_price_vnd: float = Field(ge=0)


class SupplyRestock(BaseModel):
    added_quantity: float
    new_unit_price_vnd: Optional[float] = None


class HarvestCreate(BaseModel):
    plot_id: str
    season: str = "2026-2027"
    harvest_date: str
    crop_category: str
    product_form: Optional[str] = ""
    fresh_weight_kg: float = Field(ge=0)
    dry_weight_kg: float = Field(ge=0)
    unit_price_vnd: float = Field(ge=0)
    quality_note: Optional[str] = ""


class PestReportCreate(BaseModel):
    plot_id: str
    season: str = "2026-2027"
    report_date: str
    pest_name: str
    severity: str = "MEDIUM"
    affected_trees: int = Field(default=1, ge=0)
    treatment_plan: Optional[str] = ""


class SnapshotCreate(BaseModel):
    note: Optional[str] = "Bản sao lưu nhanh trạng thái trang trại"
    custom_period: Optional[str] = None


# ==========================
# API ROUTES
# ==========================

@app.get("/api/health")
def api_health():
    with get_db() as conn:
        plots_cnt = conn.execute("SELECT COUNT(*) AS c FROM plots").fetchone()["c"]
        snaps_cnt = conn.execute("SELECT COUNT(*) AS c FROM snapshots").fetchone()["c"]
    return {
        "status": "ok",
        "app": "Hệ Thống Quản Lý Trang Trại Thông Minh 3D",
        "version": "1.0.0",
        "port": 8686,
        "plots_count": plots_cnt,
        "snapshots_count": snaps_cnt,
    }


@app.get("/api/bootstrap")
def api_bootstrap(
    season: str = Query(default="2026-2027"),
    month: str = Query(default="ALL"),
):
    current_year = datetime.now().year
    with get_db() as conn:
        raw_plots = [row_to_dict(r) for r in conn.execute("SELECT * FROM plots ORDER BY id").fetchall()]
        soil_rows = [row_to_dict(r) for r in conn.execute("SELECT * FROM soil_history ORDER BY action_date DESC, id DESC").fetchall()]
        supplies = [row_to_dict(r) for r in conn.execute("SELECT * FROM supplies ORDER BY category, name").fetchall()]

        log_query = """
            SELECT c.*, p.name AS plot_name, p.code AS plot_code, s.name AS supply_name, s.unit AS supply_unit
            FROM care_logs c
            JOIN plots p ON p.id = c.plot_id
            LEFT JOIN supplies s ON s.id = c.supply_id
            WHERE 1=1
        """
        log_params: List[Any] = []
        if season != "ALL":
            log_query += " AND c.season = ?"
            log_params.append(season)
        if month != "ALL":
            log_query += " AND substr(c.log_date, 1, 7) = ?"
            log_params.append(month)
        log_query += " ORDER BY c.log_date DESC, c.id DESC"
        care_logs = [row_to_dict(r) for r in conn.execute(log_query, log_params).fetchall()]

        harv_query = """
            SELECT h.*, p.name AS plot_name, p.code AS plot_code
            FROM harvests h
            JOIN plots p ON p.id = h.plot_id
            WHERE 1=1
        """
        harv_params: List[Any] = []
        if season != "ALL":
            harv_query += " AND h.season = ?"
            harv_params.append(season)
        if month != "ALL":
            harv_query += " AND substr(h.harvest_date, 1, 7) = ?"
            harv_params.append(month)
        harv_query += " ORDER BY h.harvest_date DESC, h.id DESC"
        harvests = [row_to_dict(r) for r in conn.execute(harv_query, harv_params).fetchall()]

        pest_query = """
            SELECT pr.*, p.name AS plot_name, p.code AS plot_code
            FROM pest_reports pr
            JOIN plots p ON p.id = pr.plot_id
            WHERE 1=1
        """
        pest_params: List[Any] = []
        if season != "ALL":
            pest_query += " AND (pr.season = ? OR pr.status = 'OPEN')"
            pest_params.append(season)
        pest_query += " ORDER BY CASE WHEN pr.status = 'OPEN' THEN 0 ELSE 1 END, pr.report_date DESC"
        pest_reports = [row_to_dict(r) for r in conn.execute(pest_query, pest_params).fetchall()]

        snapshots_raw = [row_to_dict(r) for r in conn.execute("SELECT * FROM snapshots ORDER BY created_at DESC, id DESC").fetchall()]

    for s in supplies:
        s["is_low_stock"] = float(s["stock_quantity"]) <= float(s["min_threshold"])

    plots_enriched = []
    for p in raw_plots:
        pid = p["id"]
        p["polygon_xz"] = json.loads(p.pop("polygon_xz_json", "[]"))
        p["age_years"] = max(1, current_year - int(p["planted_year"]))
        area_ha = float(p["area_m2"]) / 10000.0
        p["area_ha"] = round(area_ha, 2)
        total_plants_in_plot = int(p["tree_count"]) + int(p.get("intercrop_count") or 0)
        p["density_per_ha"] = int(round(total_plants_in_plot / area_ha)) if area_ha > 0 else 0

        p_soil = [sh for sh in soil_rows if sh["plot_id"] == pid]
        p_logs = [cl for cl in care_logs if cl["plot_id"] == pid]
        p_harvs = [hv for hv in harvests if hv["plot_id"] == pid]
        p_pests_open = [pr for pr in pest_reports if pr["plot_id"] == pid and pr["status"] == "OPEN"]

        soil_cost = sum(
            float(sh["cost_vnd"] or 0)
            for sh in p_soil
            if (month == "ALL" or str(sh["action_date"]).startswith(month))
            and (season == "ALL" or sh["action_date"][:4] in season)
        )
        care_cost = sum(float(cl["total_cost_vnd"] or 0) for cl in p_logs)
        season_cost = care_cost + soil_cost
        season_rev = sum(float(hv["revenue_vnd"] or 0) for hv in p_harvs)

        p["soil_history"] = p_soil
        p["recent_logs"] = p_logs[:5]
        p["recent_harvests"] = p_harvs[:5]
        p["open_pests"] = p_pests_open
        p["open_pests_count"] = len(p_pests_open)
        p["care_cost_vnd"] = care_cost
        p["soil_cost_vnd"] = soil_cost
        p["season_cost_vnd"] = season_cost
        p["season_revenue_vnd"] = season_rev
        p["season_profit_vnd"] = season_rev - season_cost
        p["season_fresh_kg"] = sum(float(hv["fresh_weight_kg"] or 0) for hv in p_harvs)
        p["season_dry_kg"] = sum(float(hv["dry_weight_kg"] or 0) for hv in p_harvs)
        p["last_care_summary"] = (
            f"{p_logs[0]['title']} ({p_logs[0]['log_date']})"
            if p_logs
            else "Chưa có nhật ký trong kỳ lọc"
        )
        plots_enriched.append(p)

    for sn in snapshots_raw:
        sn["summary"] = json.loads(sn.pop("summary_json", "{}"))

    total_plot_area_m2 = sum(float(p["area_m2"]) for p in plots_enriched)
    total_main_trees = sum(int(p["tree_count"]) for p in plots_enriched)
    total_intercrop_trees = sum(int(p["intercrop_count"] or 0) for p in plots_enriched)
    total_rev = sum(float(p["season_revenue_vnd"]) for p in plots_enriched)
    total_cost = sum(float(p["season_cost_vnd"]) for p in plots_enriched)
    coffee_dry_kg = sum(
        float(h["dry_weight_kg"])
        for h in harvests
        if h["crop_category"] in ("COFFEE", "INTERCROP")
    )
    pepper_dry_kg = sum(
        float(h["dry_weight_kg"])
        for h in harvests
        if h["crop_category"] == "PEPPER"
    )

    kpis = {
        "farm_total_area_ha": round(FARM_META.get("active_area_m2", FARM_META["total_area_m2"]) / 10000.0, 2),
        "original_total_area_ha": round(FARM_META["total_area_m2"] / 10000.0, 2),
        "sold_area_ha": round(FARM_META.get("sold_area_m2", 0) / 10000.0, 2),
        "cultivated_area_ha": round(total_plot_area_m2 / 10000.0, 2),
        "total_trees": total_main_trees + total_intercrop_trees,
        "main_trees": total_main_trees,
        "intercrop_trees": total_intercrop_trees,
        "season_revenue_vnd": total_rev,
        "season_cost_vnd": total_cost,
        "season_profit_vnd": total_rev - total_cost,
        "coffee_and_intercrop_dry_kg": coffee_dry_kg,
        "pepper_dry_kg": pepper_dry_kg,
        "open_pest_alerts": sum(1 for pr in pest_reports if pr["status"] == "OPEN"),
        "low_stock_supplies": sum(1 for s in supplies if s["is_low_stock"]),
    }

    changelog_text = CHANGELOG_PATH.read_text(encoding="utf-8") if CHANGELOG_PATH.exists() else ""
    agents_text = AGENTS_PATH.read_text(encoding="utf-8") if AGENTS_PATH.exists() else ""

    return {
        "map_version": MAP_VERSION,
        "farm_meta": FARM_META,
        "terrain_config": TERRAIN_CONFIG,
        "boundary_vertices_27": BOUNDARY_VERTICES_27,
        "active_boundary_xz": ACTIVE_BOUNDARY_XZ,
        "excluded_sold_zone": EXCLUDED_SOLD_ZONE,
        "infrastructure_3d": INFRASTRUCTURE_3D,
        "internal_paths": INTERNAL_PATHS,
        "areca_row": ARECA_ROW,
        "landmarks": LANDMARKS,
        "filters": {"season": season, "month": month},
        "kpis": kpis,
        "plots": plots_enriched,
        "supplies": supplies,
        "care_logs": care_logs,
        "harvests": harvests,
        "pest_reports": pest_reports,
        "snapshots": snapshots_raw,
        "changelog_md": changelog_text,
        "agents_md": agents_text,
    }


@app.put("/api/plots/{plot_id}")
def api_update_plot(plot_id: str, payload: PlotUpdateModel):
    valid_statuses = {"HEALTHY", "NEEDS_CARE", "HARVESTING", "PEST_ALERT"}
    if payload.status not in valid_statuses:
        raise HTTPException(status_code=400, detail="Trạng thái lô đất không hợp lệ.")
    with get_db() as conn:
        exists = conn.execute("SELECT id FROM plots WHERE id = ?", (plot_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Không tìm thấy lô đất.")
        conn.execute(
            """
            UPDATE plots
            SET name = ?, variety = ?, intercrop_variety = ?, area_m2 = ?,
                planted_year = ?, tree_count = ?, intercrop_count = ?,
                status = ?, moisture_percent = ?, soil_ph = ?,
                irrigation_mode = ?, notes = ?
            WHERE id = ?
            """,
            (
                payload.name,
                payload.variety,
                payload.intercrop_variety or "",
                payload.area_m2,
                payload.planted_year,
                payload.tree_count,
                payload.intercrop_count,
                payload.status,
                payload.moisture_percent,
                payload.soil_ph,
                payload.irrigation_mode or "",
                payload.notes or "",
                plot_id,
            ),
        )
    return {"status": "ok", "message": f"Đã cập nhật thông tin {payload.name}."}


@app.post("/api/plots/{plot_id}/soil-history")
def api_add_soil_improvement(plot_id: str, payload: SoilImprovementCreate):
    with get_db() as conn:
        exists = conn.execute("SELECT id FROM plots WHERE id = ?", (plot_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Không tìm thấy lô đất.")
        conn.execute(
            """
            INSERT INTO soil_history (plot_id, action_date, action, soil_ph_after, cost_vnd)
            VALUES (?, ?, ?, ?, ?)
            """,
            (plot_id, payload.action_date, payload.action, payload.soil_ph_after, payload.cost_vnd),
        )
        conn.execute("UPDATE plots SET soil_ph = ? WHERE id = ?", (payload.soil_ph_after, plot_id))
    return {"status": "ok", "message": "Đã ghi nhận lịch sử cải tạo đất và cập nhật độ pH."}


@app.post("/api/care-logs")
def api_create_care_log(payload: CareLogCreate):
    with get_db() as conn:
        plot = conn.execute("SELECT * FROM plots WHERE id = ?", (payload.plot_id,)).fetchone()
        if not plot:
            raise HTTPException(status_code=404, detail="Không tìm thấy lô đất.")

        supply_cost = 0.0
        supply_id = payload.supply_id if payload.supply_id else None
        supply_qty = float(payload.supply_qty or 0)

        if supply_id and supply_qty > 0:
            sup = conn.execute("SELECT * FROM supplies WHERE id = ?", (supply_id,)).fetchone()
            if not sup:
                raise HTTPException(status_code=404, detail="Không tìm thấy vật tư trong kho.")
            if float(sup["stock_quantity"]) < supply_qty:
                raise HTTPException(
                    status_code=400,
                    detail=f"Tồn kho '{sup['name']}' chỉ còn {sup['stock_quantity']} {sup['unit']}, không đủ để xuất {supply_qty} {sup['unit']}.",
                )
            supply_cost = round(supply_qty * float(sup["unit_price_vnd"]), 0)
            conn.execute(
                "UPDATE supplies SET stock_quantity = ROUND(stock_quantity - ?, 3) WHERE id = ?",
                (supply_qty, supply_id),
            )
        else:
            supply_id = None
            supply_qty = 0.0

        total_cost = round(supply_cost + float(payload.labor_cost_vnd or 0), 0)
        log_id = f"LOG-{datetime.now().strftime('%Y%m%d%H%M%S')}"

        conn.execute(
            """
            INSERT INTO care_logs (
                id, plot_id, season, log_date, activity_type, title,
                supply_id, supply_qty, supply_cost_vnd, labor_cost_vnd,
                total_cost_vnd, performer, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                log_id,
                payload.plot_id,
                payload.season,
                payload.log_date,
                payload.activity_type,
                payload.title,
                supply_id,
                supply_qty,
                supply_cost,
                payload.labor_cost_vnd,
                total_cost,
                payload.performer or "Đội kỹ thuật",
                payload.notes or "",
            ),
        )

        # Tự động cập nhật độ ẩm hoặc trạng thái lô đất nếu có tưới nước / chỉ định trạng thái mới
        if payload.activity_type == "IRRIGATION":
            new_moisture = min(85.0, max(float(plot["moisture_percent"]) + 14.0, 68.0))
            conn.execute("UPDATE plots SET moisture_percent = ? WHERE id = ?", (new_moisture, payload.plot_id))
            if plot["status"] == "NEEDS_CARE" and not payload.update_plot_status:
                conn.execute("UPDATE plots SET status = 'HEALTHY' WHERE id = ?", (payload.plot_id,))

        if payload.update_plot_status in {"HEALTHY", "NEEDS_CARE", "HARVESTING", "PEST_ALERT"}:
            conn.execute("UPDATE plots SET status = ? WHERE id = ?", (payload.update_plot_status, payload.plot_id))

    return {"status": "ok", "id": log_id, "total_cost_vnd": total_cost, "message": "Đã lưu nhật ký canh tác và tự động kết chuyển chi phí."}


@app.delete("/api/care-logs/{log_id}")
def api_delete_care_log(log_id: str):
    with get_db() as conn:
        row = conn.execute("SELECT * FROM care_logs WHERE id = ?", (log_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Không tìm thấy bản ghi nhật ký.")
        if row["supply_id"] and float(row["supply_qty"] or 0) > 0:
            conn.execute(
                "UPDATE supplies SET stock_quantity = ROUND(stock_quantity + ?, 3) WHERE id = ?",
                (float(row["supply_qty"]), row["supply_id"]),
            )
        conn.execute("DELETE FROM care_logs WHERE id = ?", (log_id,))
    return {"status": "ok", "message": "Đã xóa nhật ký và hoàn trả tồn kho vật tư."}


@app.post("/api/supplies")
def api_create_supply(payload: SupplyCreateOrUpdate):
    sup_id = f"SUP-{datetime.now().strftime('%Y%m%d%H%M%S')}"
    with get_db() as conn:
        conn.execute(
            """
            INSERT INTO supplies (id, name, category, stock_quantity, min_threshold, unit, unit_price_vnd)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                sup_id,
                payload.name,
                payload.category,
                payload.stock_quantity,
                payload.min_threshold,
                payload.unit,
                payload.unit_price_vnd,
            ),
        )
    return {"status": "ok", "id": sup_id, "message": f"Đã thêm vật tư '{payload.name}' vào kho."}


@app.post("/api/supplies/{supply_id}/restock")
def api_restock_supply(supply_id: str, payload: SupplyRestock):
    with get_db() as conn:
        sup = conn.execute("SELECT * FROM supplies WHERE id = ?", (supply_id,)).fetchone()
        if not sup:
            raise HTTPException(status_code=404, detail="Không tìm thấy vật tư.")
        new_qty = round(float(sup["stock_quantity"]) + float(payload.added_quantity), 3)
        if new_qty < 0:
            raise HTTPException(status_code=400, detail="Số lượng tồn kho sau điều chỉnh không được âm.")
        price = float(payload.new_unit_price_vnd) if payload.new_unit_price_vnd is not None else float(sup["unit_price_vnd"])
        conn.execute(
            "UPDATE supplies SET stock_quantity = ?, unit_price_vnd = ? WHERE id = ?",
            (new_qty, price, supply_id),
        )
    return {"status": "ok", "message": f"Đã cập nhật tồn kho '{sup['name']}' thành {new_qty} {sup['unit']}."}


@app.post("/api/harvests")
def api_create_harvest(payload: HarvestCreate):
    with get_db() as conn:
        plot = conn.execute("SELECT * FROM plots WHERE id = ?", (payload.plot_id,)).fetchone()
        if not plot:
            raise HTTPException(status_code=404, detail="Không tìm thấy lô đất.")

        billable_weight = payload.dry_weight_kg if payload.dry_weight_kg > 0 else payload.fresh_weight_kg
        revenue_vnd = round(billable_weight * payload.unit_price_vnd, 0)
        harv_id = f"HARV-{datetime.now().strftime('%Y%m%d%H%M%S')}"

        conn.execute(
            """
            INSERT INTO harvests (
                id, plot_id, season, harvest_date, crop_category, product_form,
                fresh_weight_kg, dry_weight_kg, unit_price_vnd, revenue_vnd, quality_note
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                harv_id,
                payload.plot_id,
                payload.season,
                payload.harvest_date,
                payload.crop_category,
                payload.product_form or "Nông sản tiêu chuẩn",
                payload.fresh_weight_kg,
                payload.dry_weight_kg,
                payload.unit_price_vnd,
                revenue_vnd,
                payload.quality_note or "",
            ),
        )
        if plot["status"] != "PEST_ALERT":
            conn.execute("UPDATE plots SET status = 'HARVESTING' WHERE id = ?", (payload.plot_id,))
    return {"status": "ok", "id": harv_id, "revenue_vnd": revenue_vnd, "message": "Đã ghi nhận sản lượng và doanh thu thu hoạch."}


@app.delete("/api/harvests/{harvest_id}")
def api_delete_harvest(harvest_id: str):
    with get_db() as conn:
        conn.execute("DELETE FROM harvests WHERE id = ?", (harvest_id,))
    return {"status": "ok", "message": "Đã xóa bản ghi thu hoạch."}


@app.post("/api/pest-reports")
def api_create_pest_report(payload: PestReportCreate):
    with get_db() as conn:
        plot = conn.execute("SELECT * FROM plots WHERE id = ?", (payload.plot_id,)).fetchone()
        if not plot:
            raise HTTPException(status_code=404, detail="Không tìm thấy lô đất.")
        rep_id = f"PEST-{datetime.now().strftime('%Y%m%d%H%M%S')}"
        conn.execute(
            """
            INSERT INTO pest_reports (
                id, plot_id, season, report_date, pest_name,
                severity, affected_trees, status, treatment_plan
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)
            """,
            (
                rep_id,
                payload.plot_id,
                payload.season,
                payload.report_date,
                payload.pest_name,
                payload.severity,
                payload.affected_trees,
                payload.treatment_plan or "",
            ),
        )
        conn.execute("UPDATE plots SET status = 'PEST_ALERT' WHERE id = ?", (payload.plot_id,))
    return {"status": "ok", "id": rep_id, "message": f"Đã phát cảnh báo sâu bệnh trên {plot['name']} (đồng bộ màu đỏ trên mô hình 3D)."}


@app.put("/api/pest-reports/{report_id}/resolve")
def api_resolve_pest_report(report_id: str):
    with get_db() as conn:
        rep = conn.execute("SELECT * FROM pest_reports WHERE id = ?", (report_id,)).fetchone()
        if not rep:
            raise HTTPException(status_code=404, detail="Không tìm thấy báo cáo sâu bệnh.")
        conn.execute("UPDATE pest_reports SET status = 'RESOLVED' WHERE id = ?", (report_id,))
        remaining = conn.execute(
            "SELECT COUNT(*) AS c FROM pest_reports WHERE plot_id = ? AND status = 'OPEN'",
            (rep["plot_id"],),
        ).fetchone()["c"]
        if remaining == 0:
            conn.execute("UPDATE plots SET status = 'HEALTHY' WHERE id = ?", (rep["plot_id"],))
    return {"status": "ok", "message": "Đã xác nhận xử lý dứt điểm ổ sâu bệnh và cập nhật lại trạng thái lô đất."}


@app.post("/api/snapshots")
def api_create_snapshot(payload: SnapshotCreate):
    now = datetime.now()
    with get_db() as conn:
        cnt = conn.execute("SELECT COUNT(*) AS c FROM snapshots").fetchone()["c"]
        minor_ver = cnt
        version_tag = f"v1.{minor_ver}_{now.strftime('%Y-%m-%d_%H%M%S')}"
        period_code = payload.custom_period or now.strftime("%Y_%m")
        snap = export_snapshot_internal(
            conn,
            version_tag=version_tag,
            period_code=period_code,
            note=payload.note or f"Bản sao lưu định kỳ {period_code}",
            update_changelog=True,
        )
    return {"status": "ok", "snapshot": snap, "message": f"Đã lưu phiên bản {version_tag} (Kỳ {period_code}) và cập nhật CHANGELOG.md."}


@app.post("/api/snapshots/{snapshot_id}/restore")
def api_restore_snapshot(snapshot_id: str):
    with get_db() as conn:
        snap = conn.execute("SELECT * FROM snapshots WHERE id = ?", (snapshot_id,)).fetchone()
        if not snap:
            raise HTTPException(status_code=404, detail="Không tìm thấy bản sao lưu.")
        filepath = SNAPSHOT_DIR / snap["filename"]
        if not filepath.exists():
            raise HTTPException(status_code=404, detail="File JSON của bản sao lưu không tồn tại trên ổ đĩa.")

        raw_json = json.loads(filepath.read_text(encoding="utf-8"))
        data = raw_json.get("data", {})

        conn.execute("DELETE FROM soil_history")
        conn.execute("DELETE FROM care_logs")
        conn.execute("DELETE FROM harvests")
        conn.execute("DELETE FROM pest_reports")
        conn.execute("DELETE FROM supplies")
        conn.execute("DELETE FROM plots")

        for p in data.get("plots", []):
            conn.execute(
                """
                INSERT INTO plots (
                    id, code, name, crop_type, variety, intercrop_variety,
                    area_m2, planted_year, tree_count, intercrop_count,
                    status, moisture_percent, soil_ph, irrigation_mode, notes, polygon_xz_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    p["id"],
                    p["code"],
                    p["name"],
                    p["crop_type"],
                    p["variety"],
                    p.get("intercrop_variety", ""),
                    p["area_m2"],
                    p["planted_year"],
                    p["tree_count"],
                    p.get("intercrop_count", 0),
                    p["status"],
                    p["moisture_percent"],
                    p["soil_ph"],
                    p.get("irrigation_mode", ""),
                    p.get("notes", ""),
                    p["polygon_xz_json"],
                ),
            )

        for sh in data.get("soil_history", []):
            conn.execute(
                """
                INSERT INTO soil_history (plot_id, action_date, action, soil_ph_after, cost_vnd)
                VALUES (?, ?, ?, ?, ?)
                """,
                (sh["plot_id"], sh["action_date"], sh["action"], sh["soil_ph_after"], sh.get("cost_vnd", 0)),
            )

        for s in data.get("supplies", []):
            conn.execute(
                """
                INSERT INTO supplies (id, name, category, stock_quantity, min_threshold, unit, unit_price_vnd)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (s["id"], s["name"], s["category"], s["stock_quantity"], s["min_threshold"], s["unit"], s["unit_price_vnd"]),
            )

        for cl in data.get("care_logs", []):
            conn.execute(
                """
                INSERT INTO care_logs (
                    id, plot_id, season, log_date, activity_type, title,
                    supply_id, supply_qty, supply_cost_vnd, labor_cost_vnd,
                    total_cost_vnd, performer, notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    cl["id"],
                    cl["plot_id"],
                    cl["season"],
                    cl["log_date"],
                    cl["activity_type"],
                    cl["title"],
                    cl.get("supply_id"),
                    cl.get("supply_qty", 0),
                    cl.get("supply_cost_vnd", 0),
                    cl.get("labor_cost_vnd", 0),
                    cl.get("total_cost_vnd", 0),
                    cl.get("performer", ""),
                    cl.get("notes", ""),
                ),
            )

        for hv in data.get("harvests", []):
            conn.execute(
                """
                INSERT INTO harvests (
                    id, plot_id, season, harvest_date, crop_category, product_form,
                    fresh_weight_kg, dry_weight_kg, unit_price_vnd, revenue_vnd, quality_note
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    hv["id"],
                    hv["plot_id"],
                    hv["season"],
                    hv["harvest_date"],
                    hv["crop_category"],
                    hv.get("product_form", ""),
                    hv["fresh_weight_kg"],
                    hv["dry_weight_kg"],
                    hv["unit_price_vnd"],
                    hv["revenue_vnd"],
                    hv.get("quality_note", ""),
                ),
            )

        for pr in data.get("pest_reports", []):
            conn.execute(
                """
                INSERT INTO pest_reports (
                    id, plot_id, season, report_date, pest_name,
                    severity, affected_trees, status, treatment_plan
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    pr["id"],
                    pr["plot_id"],
                    pr["season"],
                    pr["report_date"],
                    pr["pest_name"],
                    pr["severity"],
                    pr.get("affected_trees", 0),
                    pr["status"],
                    pr.get("treatment_plan", ""),
                ),
            )

    append_snapshot_to_changelog(
        snap["version_tag"],
        snap["period_code"],
        f"[KHÔI PHỤC DỮ LIỆU] Đã khôi phục trạng thái trang trại về bản sao lưu {snap['version_tag']}",
        datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
    )
    return {"status": "ok", "message": f"Đã khôi phục hoàn chỉnh dữ liệu về phiên bản {snap['version_tag']}."}


@app.get("/api/snapshots/{snapshot_id}/download")
def api_download_snapshot(snapshot_id: str):
    with get_db() as conn:
        snap = conn.execute("SELECT * FROM snapshots WHERE id = ?", (snapshot_id,)).fetchone()
        if not snap:
            raise HTTPException(status_code=404, detail="Không tìm thấy bản sao lưu.")
        filepath = SNAPSHOT_DIR / snap["filename"]
        if not filepath.exists():
            raise HTTPException(status_code=404, detail="Không tìm thấy file JSON.")
    return FileResponse(path=str(filepath), filename=snap["filename"], media_type="application/json")


app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")


@app.get("/favicon.ico")
def serve_favicon():
    svg = (
        "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 64 64'>"
        "<rect width='64' height='64' rx='16' fill='#059669'/>"
        "<circle cx='32' cy='32' r='16' fill='#34d399'/>"
        "</svg>"
    )
    return Response(content=svg, media_type="image/svg+xml")


@app.get("/")
def serve_index():
    index_file = STATIC_DIR / "index.html"
    if not index_file.exists():
        return JSONResponse({"message": "Frontend index.html đang được khởi tạo..."})
    return FileResponse(str(index_file))


init_database()

if __name__ == "__main__":
    uvicorn.run("app:app", host="127.0.0.1", port=8686, reload=False)
