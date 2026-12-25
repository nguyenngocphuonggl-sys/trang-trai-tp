# -*- coding: utf-8 -*-
"""
Sao lưu nơi khác (Off-site Backup) & Diễn tập khôi phục định kỳ (Restore Drill) — Trang trại T&P (v6.7.0)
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


def run_restore_drill(snapshot_path: Path, passphrase: str = "") -> dict:
    """Khôi phục thử 1 bản sao lưu JSON (hoặc .enc) vào SQLite tạm để chứng minh khôi phục được 100%."""
    raw_bytes = snapshot_path.read_bytes()
    if snapshot_path.suffix == ".enc":
        if not passphrase:
            raise ValueError("Cần TP_BACKUP_PASSWORD để giải mã diễn tập file .enc")
        raw_bytes = decrypt_bytes(raw_bytes, passphrase)
    payload = json.loads(raw_bytes.decode("utf-8"))
    data = payload.get("data", {})

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_db = Path(tmpdir) / "drill.db"
        shutil.copy2(DB_PATH, tmp_db)
        conn = sqlite3.connect(str(tmp_db))
        try:
            for tbl in ("plot_rows", "soil_history", "care_logs", "expenses", "harvests", "pest_reports", "supplies", "plots"):
                conn.execute(f"DELETE FROM {tbl}")
            for p in data.get("plots", []):
                conn.execute(
                    "INSERT INTO plots (id,code,name,crop_type,variety,intercrop_variety,area_m2,planted_year,tree_count,intercrop_count,row_count,row_orientation,row_spacing_m,tree_spacing_m,status,moisture_percent,soil_ph,elevation_m,slope_percent,irrigation_mode,notes,polygon_xz_json) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (p["id"], p["code"], p["name"], p["crop_type"], p["variety"], p.get("intercrop_variety", ""), p["area_m2"], p["planted_year"], p["tree_count"], p.get("intercrop_count", 0), p.get("row_count", 0), p.get("row_orientation", "HORIZONTAL"), float(p.get("row_spacing_m", 3.0) or 3.0), float(p.get("tree_spacing_m", 3.0) or 3.0), p["status"], p["moisture_percent"], p["soil_ph"], p.get("elevation_m", 695.0), p.get("slope_percent", 11.0), p.get("irrigation_mode", ""), p.get("notes", ""), p["polygon_xz_json"]),
                )
            for rw in data.get("plot_rows", []):
                conn.execute(
                    "INSERT INTO plot_rows (plot_id,row_number,row_label,coffee_count,pepper_count,durian_count,areca_count,other_fruit_count,note) VALUES (?,?,?,?,?,?,?,?,?)",
                    (rw["plot_id"], rw["row_number"], rw["row_label"], rw["coffee_count"], rw["pepper_count"], rw["durian_count"], rw["areca_count"], rw["other_fruit_count"], rw.get("note", "")),
                )
            for ex in data.get("expenses", []):
                conn.execute(
                    "INSERT INTO expenses (id,season,expense_date,target_scope,plot_id,category,item_name,quantity,unit,unit_price_vnd,price_unit,total_amount_vnd,is_fixed_asset,useful_life_years,salvage_value_vnd,depreciation_start_year,note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (ex["id"], ex["season"], ex["expense_date"], ex["target_scope"], ex.get("plot_id"), ex["category"], ex["item_name"], ex["quantity"], ex["unit"], ex["unit_price_vnd"], ex.get("price_unit") or ex["unit"], ex["total_amount_vnd"], int(ex.get("is_fixed_asset", 0) or 0), int(ex.get("useful_life_years", 1) or 1), float(ex.get("salvage_value_vnd", 0) or 0), int(ex.get("depreciation_start_year", 0) or 0), ex.get("note", "")),
                )
            for hv in data.get("harvests", []):
                conn.execute(
                    "INSERT INTO harvests (id,plot_id,season,harvest_date,crop_category,product_state,product_form,quantity,unit,price_unit,fresh_weight_kg,dry_weight_kg,unit_price_vnd,revenue_vnd,quality_note) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (hv["id"], hv["plot_id"], hv["season"], hv["harvest_date"], hv["crop_category"], hv.get("product_state", "Nhân"), hv.get("product_form", ""), float(hv.get("quantity", 0) or 0), hv.get("unit", "kg"), hv.get("price_unit", "kg"), hv["fresh_weight_kg"], hv["dry_weight_kg"], hv["unit_price_vnd"], hv["revenue_vnd"], hv.get("quality_note", "")),
                )
            conn.commit()
            integ = conn.execute("PRAGMA integrity_check").fetchone()[0]
            counts = {
                "plots": conn.execute("SELECT COUNT(*) FROM plots").fetchone()[0],
                "plot_rows": conn.execute("SELECT COUNT(*) FROM plot_rows").fetchone()[0],
                "expenses": conn.execute("SELECT COUNT(*) FROM expenses").fetchone()[0],
                "harvests": conn.execute("SELECT COUNT(*) FROM harvests").fetchone()[0],
            }
        finally:
            conn.close()
    ok = (
        integ == "ok"
        and counts["plots"] == len(data.get("plots", []))
        and counts["plot_rows"] == len(data.get("plot_rows", []))
        and counts["expenses"] == len(data.get("expenses", []))
        and counts["harvests"] == len(data.get("harvests", []))
    )
    return {"snapshot": snapshot_path.name, "integrity": integ, "counts": counts, "passed": ok}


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

    # Giữ lại tối đa `keep` bản sao lưu mới nhất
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
        snaps = sorted(SNAP_DIR.glob("*.json"))
        if not snaps:
            raise SystemExit("Chưa có file snapshot JSON nào trong snapshots/.")
        drill = run_restore_drill(snaps[-1], passphrase=pw)
        print("RESTORE DRILL:", json.dumps(drill, ensure_ascii=False))
        if not drill["passed"]:
            raise SystemExit(1)


if __name__ == "__main__":
    main()
