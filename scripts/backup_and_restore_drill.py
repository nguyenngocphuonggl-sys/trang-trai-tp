# -*- coding: utf-8 -*-
"""
Sao lưu nơi khác (Off-site Backup) & Diễn tập khôi phục định kỳ ĐỦ 14 BẢNG (Restore Drill) — Trang trại T&P (v6.10.2)
- KHÔNG chạm vào dữ liệu thật khi diễn tập khôi phục (chạy trong thư mục tạm).
- Hỗ trợ mã hóa sao lưu bằng Fernet + PBKDF2-SHA256 qua biến môi trường TP_BACKUP_PASSWORD (tùy chọn).
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import json
import os
import secrets
import shutil
import sqlite3
import tempfile
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "data" / "farm_management.db"
SNAP_DIR = ROOT / "snapshots"
EXPORTS_DIR = ROOT / "exports"


def encrypt_bytes(raw: bytes, passphrase: str) -> bytes:
    from cryptography.fernet import Fernet
    salt = secrets.token_bytes(16)
    dk = hashlib.pbkdf2_hmac("sha256", passphrase.encode("utf-8"), salt, 200000, dklen=32)
    return b"TPENC1|" + salt + b"|" + Fernet(base64.urlsafe_b64encode(dk)).encrypt(raw)


def decrypt_bytes(enc: bytes, passphrase: str) -> bytes:
    from cryptography.fernet import Fernet
    if not enc.startswith(b"TPENC1|"):
        raise ValueError("Định dạng file mã hóa không hợp lệ.")
    rest = enc[len(b"TPENC1|"):]
    if len(rest) <= 17 or rest[16:17] != b"|":
        raise ValueError("Dấu phân tách dữ liệu mã hóa không hợp lệ.")
    salt, token = rest[:16], rest[17:]
    dk = hashlib.pbkdf2_hmac("sha256", passphrase.encode("utf-8"), salt, 200000, dklen=32)
    return Fernet(base64.urlsafe_b64encode(dk)).decrypt(token)


def run_restore_drill(snapshot_path: Path, passphrase: str = "", source_db: Path | None = None) -> dict:
    """Khôi phục thử toàn bộ các bảng trong bản sao lưu JSON (hoặc .enc) vào SQLite tạm."""
    raw_bytes = snapshot_path.read_bytes()
    if snapshot_path.suffix == ".enc":
        if not passphrase:
            raise ValueError("Cần TP_BACKUP_PASSWORD để giải mã diễn tập file .enc")
        raw_bytes = decrypt_bytes(raw_bytes, passphrase)
    payload = json.loads(raw_bytes.decode("utf-8"))
    data = payload.get("data", {})
    base_db = source_db or DB_PATH

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_db = Path(tmpdir) / "drill.db"
        shutil.copy2(base_db, tmp_db)
        conn = sqlite3.connect(str(tmp_db))
        try:
            conn.execute("PRAGMA foreign_keys = OFF;")
            # Đảm bảo đủ schema mới khi diễn tập khôi phục trên bản DB cũ
            conn.execute("CREATE TABLE IF NOT EXISTS closed_periods (period_key TEXT PRIMARY KEY, period_type TEXT NOT NULL DEFAULT 'SEASON', locked_at TEXT NOT NULL, locked_by TEXT DEFAULT '', reason TEXT DEFAULT '')")
            conn.execute("CREATE TABLE IF NOT EXISTS material_purchases (id TEXT PRIMARY KEY, season TEXT NOT NULL DEFAULT '2027', purchase_date TEXT NOT NULL, item_key TEXT NOT NULL, item_name TEXT NOT NULL, unit TEXT NOT NULL DEFAULT 'kg', quantity REAL NOT NULL DEFAULT 0, unit_price_vnd REAL NOT NULL DEFAULT 0, price_unit TEXT DEFAULT '', total_amount_vnd REAL NOT NULL DEFAULT 0, category TEXT DEFAULT 'OTHER', item_type TEXT DEFAULT 'CONSUMABLE', supplier_note TEXT DEFAULT '', source_expense_id TEXT DEFAULT '', deleted_at TEXT DEFAULT NULL, updated_at TEXT DEFAULT '')")
            conn.execute("CREATE TABLE IF NOT EXISTS material_issues (id TEXT PRIMARY KEY, season TEXT NOT NULL DEFAULT '2027', issue_date TEXT NOT NULL, item_key TEXT NOT NULL, item_name TEXT NOT NULL, unit TEXT NOT NULL DEFAULT 'kg', quantity REAL NOT NULL DEFAULT 0, target_type TEXT NOT NULL DEFAULT 'GENERAL', target_ref TEXT DEFAULT '', target_label TEXT DEFAULT '', category TEXT DEFAULT 'OTHER', item_type TEXT DEFAULT 'CONSUMABLE', useful_life_months INTEGER DEFAULT 0, created_asset_id TEXT DEFAULT '', note TEXT DEFAULT '', deleted_at TEXT DEFAULT NULL, updated_at TEXT DEFAULT '')")
            conn.execute("CREATE TABLE IF NOT EXISTS asset_events (id TEXT PRIMARY KEY, asset_expense_id TEXT NOT NULL, event_type TEXT NOT NULL, event_date TEXT NOT NULL, season TEXT NOT NULL DEFAULT '2027', quantity_damaged REAL DEFAULT 0, recovery_amount_vnd REAL DEFAULT 0, repair_cost_vnd REAL DEFAULT 0, allocation_months INTEGER DEFAULT 1, repair_content TEXT DEFAULT '', repair_date TEXT DEFAULT '', reason TEXT DEFAULT '', note TEXT DEFAULT '', deleted_at TEXT DEFAULT NULL, created_at TEXT NOT NULL, updated_at TEXT DEFAULT '')")
            conn.execute("CREATE TABLE IF NOT EXISTS irrigation_plans (id TEXT PRIMARY KEY, name TEXT NOT NULL, data_json TEXT NOT NULL, is_active INTEGER NOT NULL DEFAULT 0, updated_at TEXT NOT NULL DEFAULT '', deleted_at TEXT DEFAULT NULL)")
            for tbl in ("plot_rows", "soil_history", "care_logs", "expenses", "harvests", "pest_reports", "supplies", "plots"):
                conn.execute(f"DELETE FROM {tbl}")
            if data.get("categories"):
                conn.execute("DELETE FROM categories")
                for c in data["categories"]:
                    conn.execute(
                        "INSERT INTO categories (code,type,name,icon,sort_order) VALUES (?,?,?,?,?)",
                        (c["code"], c["type"], c["name"], c.get("icon", "📌"), c.get("sort_order", 99)),
                    )
            trees_src = data.get("custom_trees")
            if trees_src is None:
                trees_src = data.get("special_trees")
            if trees_src is not None:
                conn.execute("DELETE FROM custom_trees")
                now_fb = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
                for idx, tr in enumerate(trees_src):
                    conn.execute(
                        "INSERT INTO custom_trees (id,tree_type,name,x,z,note,created_at) VALUES (?,?,?,?,?,?,?)",
                        (tr.get("id") or f"CT-DRILL-{idx + 1}", (tr.get("type") or tr.get("tree_type") or "OTHER").upper(), tr.get("name", "Cây"), float(tr.get("x", 0)), float(tr.get("z", 0)), tr.get("note", ""), tr.get("created_at") or now_fb),
                    )
            if data.get("closed_periods") is not None:
                conn.execute("DELETE FROM closed_periods")
                for cp in data["closed_periods"]:
                    conn.execute(
                        "INSERT INTO closed_periods (period_key,period_type,locked_at,locked_by,reason) VALUES (?,?,?,?,?)",
                        (cp["period_key"], cp.get("period_type", "SEASON"), cp.get("locked_at", ""), cp.get("locked_by", ""), cp.get("reason", "")),
                    )
            if data.get("estimation_norms"):
                conn.execute("INSERT OR REPLACE INTO meta (key,value) VALUES ('estimation_norms_json',?)", (json.dumps(data["estimation_norms"], ensure_ascii=False),))
            if data.get("pepper_pole_positions") is not None:
                conn.execute("INSERT OR REPLACE INTO meta (key,value) VALUES ('pepper_pole_positions',?)", (json.dumps(data["pepper_pole_positions"], ensure_ascii=False),))
            if data.get("tree_overrides") is not None:
                conn.execute("INSERT OR REPLACE INTO meta (key,value) VALUES ('tree_overrides_json',?)", (json.dumps(data["tree_overrides"], ensure_ascii=False),))
            for p in data.get("plots", []):
                conn.execute(
                    "INSERT INTO plots (id,code,name,crop_type,variety,intercrop_variety,area_m2,planted_year,tree_count,intercrop_count,row_count,row_orientation,row_spacing_m,tree_spacing_m,status,moisture_percent,soil_ph,elevation_m,slope_percent,irrigation_mode,notes,polygon_xz_json) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (p["id"], p["code"], p["name"], p["crop_type"], p["variety"], p.get("intercrop_variety", ""), p["area_m2"], p["planted_year"], p["tree_count"], p.get("intercrop_count", 0), p.get("row_count", 0), p.get("row_orientation", "HORIZONTAL"), float(p.get("row_spacing_m", 3.0) or 3.0), float(p.get("tree_spacing_m", 3.0) or 3.0), p["status"], p["moisture_percent"], p["soil_ph"], p.get("elevation_m", 695.0), p.get("slope_percent", 11.0), p.get("irrigation_mode", ""), p.get("notes", ""), p["polygon_xz_json"]),
                )
            for rw in data.get("plot_rows", []):
                conn.execute(
                    "INSERT INTO plot_rows (plot_id,row_number,row_label,coffee_count,pepper_count,durian_count,areca_count,other_fruit_count,note,deleted_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?)",
                    (rw["plot_id"], rw["row_number"], rw["row_label"], rw["coffee_count"], rw["pepper_count"], rw["durian_count"], rw["areca_count"], rw["other_fruit_count"], rw.get("note", ""), rw.get("deleted_at"), rw.get("updated_at", "")),
                )
            for sh in data.get("soil_history", []):
                conn.execute(
                    "INSERT INTO soil_history (plot_id,action_date,action,soil_ph_after,cost_vnd) VALUES (?,?,?,?,?)",
                    (sh["plot_id"], sh["action_date"], sh["action"], sh["soil_ph_after"], sh.get("cost_vnd", 0)),
                )
            for s in data.get("supplies", []):
                conn.execute(
                    "INSERT INTO supplies (id,name,category,stock_quantity,min_threshold,unit,unit_price_vnd) VALUES (?,?,?,?,?,?,?)",
                    (s["id"], s["name"], s["category"], s["stock_quantity"], s["min_threshold"], s["unit"], s["unit_price_vnd"]),
                )
            for ex in data.get("expenses", []):
                conn.execute(
                    "INSERT INTO expenses (id,season,expense_date,target_scope,plot_id,category,item_name,quantity,unit,unit_price_vnd,price_unit,total_amount_vnd,is_fixed_asset,useful_life_years,useful_life_months,salvage_value_vnd,depreciation_start_year,depreciation_start_ym,source_issue_id,migrated_to_inventory,note,deleted_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (ex["id"], ex["season"], ex["expense_date"], ex["target_scope"], ex.get("plot_id"), ex["category"], ex["item_name"], ex["quantity"], ex["unit"], ex["unit_price_vnd"], ex.get("price_unit") or ex["unit"], ex["total_amount_vnd"], int(ex.get("is_fixed_asset", 0) or 0), int(ex.get("useful_life_years", 1) or 1), int(ex.get("useful_life_months", 0) or 0), float(ex.get("salvage_value_vnd", 0) or 0), int(ex.get("depreciation_start_year", 0) or 0), ex.get("depreciation_start_ym", ""), ex.get("source_issue_id", ""), int(ex.get("migrated_to_inventory", 0) or 0), ex.get("note", ""), ex.get("deleted_at"), ex.get("updated_at", "")),
                )
            for cl in data.get("care_logs", []):
                conn.execute(
                    "INSERT INTO care_logs (id,plot_id,season,log_date,activity_type,title,supply_id,supply_qty,supply_cost_vnd,labor_cost_vnd,total_cost_vnd,performer,notes,deleted_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (cl["id"], cl["plot_id"], cl["season"], cl["log_date"], cl["activity_type"], cl["title"], cl.get("supply_id"), cl.get("supply_qty", 0), cl.get("supply_cost_vnd", 0), cl.get("labor_cost_vnd", 0), cl.get("total_cost_vnd", 0), cl.get("performer", ""), cl.get("notes", ""), cl.get("deleted_at")),
                )
            for hv in data.get("harvests", []):
                conn.execute(
                    "INSERT INTO harvests (id,plot_id,season,harvest_date,crop_category,product_state,product_form,quantity,unit,price_unit,fresh_weight_kg,dry_weight_kg,unit_price_vnd,revenue_vnd,quality_note,deleted_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (hv["id"], hv["plot_id"], hv["season"], hv["harvest_date"], hv["crop_category"], hv.get("product_state", "Nhân"), hv.get("product_form", ""), float(hv.get("quantity", 0) or 0), hv.get("unit", "kg"), hv.get("price_unit", "kg"), hv["fresh_weight_kg"], hv["dry_weight_kg"], hv["unit_price_vnd"], hv["revenue_vnd"], hv.get("quality_note", ""), hv.get("deleted_at"), hv.get("updated_at", "")),
                )
            for pr in data.get("pest_reports", []):
                conn.execute(
                    "INSERT INTO pest_reports (id,plot_id,season,report_date,pest_name,severity,affected_trees,status,treatment_plan) VALUES (?,?,?,?,?,?,?,?,?)",
                    (pr["id"], pr["plot_id"], pr["season"], pr["report_date"], pr["pest_name"], pr["severity"], pr.get("affected_trees", 0), pr["status"], pr.get("treatment_plan", "")),
                )
            if data.get("material_purchases") is not None:
                conn.execute("DELETE FROM material_purchases")
                for mp in data["material_purchases"]:
                    conn.execute(
                        "INSERT INTO material_purchases (id,season,purchase_date,item_key,item_name,unit,quantity,unit_price_vnd,price_unit,total_amount_vnd,category,item_type,supplier_note,source_expense_id,deleted_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        (mp["id"], mp.get("season", "2027"), mp["purchase_date"], mp.get("item_key", ""), mp["item_name"], mp["unit"], float(mp["quantity"]), float(mp["unit_price_vnd"]), mp.get("price_unit") or mp["unit"], float(mp["total_amount_vnd"]), mp.get("category", "OTHER"), mp.get("item_type", "CONSUMABLE"), mp.get("supplier_note", ""), mp.get("source_expense_id", ""), mp.get("deleted_at"), mp.get("updated_at", "")),
                    )
            if data.get("material_issues") is not None:
                conn.execute("DELETE FROM material_issues")
                for mi in data["material_issues"]:
                    conn.execute(
                        "INSERT INTO material_issues (id,season,issue_date,item_key,item_name,unit,quantity,target_type,target_ref,target_label,category,item_type,useful_life_months,created_asset_id,note,deleted_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        (mi["id"], mi.get("season", "2027"), mi["issue_date"], mi.get("item_key", ""), mi["item_name"], mi["unit"], float(mi["quantity"]), mi.get("target_type", "GENERAL"), mi.get("target_ref", ""), mi.get("target_label", ""), mi.get("category", "OTHER"), mi.get("item_type", "CONSUMABLE"), int(mi.get("useful_life_months") or 0), mi.get("created_asset_id", ""), mi.get("note", ""), mi.get("deleted_at"), mi.get("updated_at", "")),
                    )
            if data.get("asset_events") is not None:
                conn.execute("DELETE FROM asset_events")
                for ae in data["asset_events"]:
                    conn.execute(
                        "INSERT INTO asset_events (id,asset_expense_id,event_type,event_date,season,quantity_damaged,recovery_amount_vnd,repair_cost_vnd,allocation_months,repair_content,repair_date,reason,note,deleted_at,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                        (ae["id"], ae["asset_expense_id"], ae["event_type"], ae["event_date"], ae.get("season", "2027"), float(ae.get("quantity_damaged", 0) or 0), float(ae.get("recovery_amount_vnd", 0) or 0), float(ae.get("repair_cost_vnd", 0) or 0), max(1, int(ae.get("allocation_months") or 1)), ae.get("repair_content", ""), ae.get("repair_date", ""), ae.get("reason", ""), ae.get("note", ""), ae.get("deleted_at"), ae.get("created_at", ""), ae.get("updated_at", "")),
                    )
            if data.get("irrigation_plans") is not None:
                conn.execute("DELETE FROM irrigation_plans")
                for ip in data["irrigation_plans"]:
                    dj = ip.get("data_json") if ip.get("data_json") is not None else json.dumps(ip.get("data") or {}, ensure_ascii=False)
                    conn.execute(
                        "INSERT INTO irrigation_plans (id,name,data_json,is_active,updated_at,deleted_at) VALUES (?,?,?,?,?,?)",
                        (ip["id"], ip.get("name", "Phương án"), dj, 1 if ip.get("is_active") else 0, ip.get("updated_at", ""), ip.get("deleted_at")),
                    )
            conn.execute("PRAGMA foreign_keys = ON;")
            conn.commit()
            integ = conn.execute("PRAGMA integrity_check").fetchone()[0]
            fk_errs = len(conn.execute("PRAGMA foreign_key_check").fetchall())
            counts = {
                "plots": conn.execute("SELECT COUNT(*) FROM plots").fetchone()[0],
                "plot_rows": conn.execute("SELECT COUNT(*) FROM plot_rows").fetchone()[0],
                "soil_history": conn.execute("SELECT COUNT(*) FROM soil_history").fetchone()[0],
                "supplies": conn.execute("SELECT COUNT(*) FROM supplies").fetchone()[0],
                "expenses": conn.execute("SELECT COUNT(*) FROM expenses").fetchone()[0],
                "care_logs": conn.execute("SELECT COUNT(*) FROM care_logs").fetchone()[0],
                "harvests": conn.execute("SELECT COUNT(*) FROM harvests").fetchone()[0],
                "pest_reports": conn.execute("SELECT COUNT(*) FROM pest_reports").fetchone()[0],
                "categories": conn.execute("SELECT COUNT(*) FROM categories").fetchone()[0],
                "custom_trees": conn.execute("SELECT COUNT(*) FROM custom_trees").fetchone()[0],
                "closed_periods": conn.execute("SELECT COUNT(*) FROM closed_periods").fetchone()[0],
                "material_purchases": conn.execute("SELECT COUNT(*) FROM material_purchases").fetchone()[0],
                "material_issues": conn.execute("SELECT COUNT(*) FROM material_issues").fetchone()[0],
                "asset_events": conn.execute("SELECT COUNT(*) FROM asset_events").fetchone()[0],
                "irrigation_plans": conn.execute("SELECT COUNT(*) FROM irrigation_plans").fetchone()[0],
            }
        finally:
            conn.close()

    expected = {
        "plots": len(data.get("plots", [])),
        "plot_rows": len(data.get("plot_rows", [])),
        "soil_history": len(data.get("soil_history", [])),
        "supplies": len(data.get("supplies", [])),
        "expenses": len(data.get("expenses", [])),
        "care_logs": len(data.get("care_logs", [])),
        "harvests": len(data.get("harvests", [])),
        "pest_reports": len(data.get("pest_reports", [])),
        "categories": len(data.get("categories", [])) if data.get("categories") is not None else counts["categories"],
        "custom_trees": len(trees_src) if trees_src is not None else counts["custom_trees"],
        "closed_periods": len(data.get("closed_periods", [])) if data.get("closed_periods") is not None else counts["closed_periods"],
        "material_purchases": len(data.get("material_purchases", [])) if data.get("material_purchases") is not None else counts["material_purchases"],
        "material_issues": len(data.get("material_issues", [])) if data.get("material_issues") is not None else counts["material_issues"],
        "asset_events": len(data.get("asset_events", [])) if data.get("asset_events") is not None else counts["asset_events"],
        "irrigation_plans": len(data.get("irrigation_plans", [])) if data.get("irrigation_plans") is not None else counts["irrigation_plans"],
    }
    ok = integ == "ok" and fk_errs == 0 and all(counts[k] == v for k, v in expected.items())
    return {"snapshot": snapshot_path.name, "integrity": integ, "fk_errors": fk_errs, "counts": counts, "tables_checked": len(expected), "passed": ok}


def run_offsite_backup(dest_dir: Path, keep: int = 10, passphrase: str = "") -> dict:
    dest_dir.mkdir(parents=True, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    batch_dir = dest_dir / f"TrangTraiTP_Backup_{ts}"
    batch_dir.mkdir(parents=True, exist_ok=True)

    # Sao chép DB bằng sqlite backup API để đảm bảo an toàn khi server đang chạy
    dst_db = batch_dir / "farm_management.db"
    src_conn = sqlite3.connect(str(DB_PATH))
    dst_conn = sqlite3.connect(str(dst_db))
    src_conn.backup(dst_conn)
    dst_conn.close()
    src_conn.close()

    if passphrase:
        enc_db = encrypt_bytes(dst_db.read_bytes(), passphrase)
        (batch_dir / "farm_management.db.enc").write_bytes(enc_db)
        dst_db.unlink()

    zips = sorted(EXPORTS_DIR.glob("TrangTraiTP_Portable_*.zip"))
    if zips:
        shutil.copy2(zips[-1], batch_dir / zips[-1].name)

    snaps = sorted(SNAP_DIR.glob("*.json"))
    if snaps:
        shutil.copy2(snaps[-1], batch_dir / snaps[-1].name)

    all_batches = sorted([d for d in dest_dir.glob("TrangTraiTP_Backup_*") if d.is_dir()])
    for old in all_batches[:-keep]:
        shutil.rmtree(old, ignore_errors=True)

    return {"dest": str(batch_dir), "encrypted": bool(passphrase), "kept_total": min(len(all_batches), keep)}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--drill", action="store_true", help="Diễn tập khôi phục snapshot mới nhất vào DB tạm")
    parser.add_argument("--offsite-dir", default=os.environ.get("TP_OFFSITE_BACKUP_DIR", ""), help="Thư mục sao lưu ngoài (ổ khác / OneDrive / Google Drive)")
    parser.add_argument("--keep", type=int, default=10)
    args = parser.parse_args()
    pw = (os.environ.get("TP_BACKUP_PASSWORD") or "").strip()

    if args.offsite_dir:
        res = run_offsite_backup(Path(args.offsite_dir), keep=args.keep, passphrase=pw)
        print("OFFSITE BACKUP OK:", json.dumps(res, ensure_ascii=False))
    if args.drill or not args.offsite_dir:
        snaps = sorted(SNAP_DIR.glob("*.json"), key=lambda p: p.stat().st_mtime)
        if not snaps:
            raise SystemExit("Chưa có file snapshot JSON nào trong snapshots/.")
        drill = run_restore_drill(snaps[-1], passphrase=pw)
        print("RESTORE DRILL:", json.dumps(drill, ensure_ascii=False))
        if not drill["passed"]:
            raise SystemExit(1)


if __name__ == "__main__":
    main()
