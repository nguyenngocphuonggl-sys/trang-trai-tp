# -*- coding: utf-8 -*-
"""
Đồng bộ & Sao lưu Hai Chiều giữa Local SQLite và Turso Cloud SQLite (v6.8.0)
- Đẩy dữ liệu thật hiện tại từ máy lên Turso Cloud:
    python scripts/sync_db_to_turso.py --push
- Kéo bản sao lưu từ Turso Cloud về máy (lưu file riêng trong backups/, KHÔNG ghi đè DB thật):
    python scripts/sync_db_to_turso.py --pull
- Có thể đặt TURSO_DATABASE_URL & TURSO_AUTH_TOKEN qua biến môi trường hoặc file .env.
"""

from __future__ import annotations

import argparse
import json
import os
import sqlite3
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import turso_db

DB_PATH = ROOT / "data" / "farm_management.db"
BACKUP_DIR = ROOT / "backups"
TABLES_ORDER = [
    "meta",
    "categories",
    "plots",
    "plot_rows",
    "soil_history",
    "supplies",
    "expenses",
    "care_logs",
    "harvests",
    "pest_reports",
    "custom_trees",
    "snapshots",
    "snapshot_blobs",
    "audit_log",
]


def load_dotenv_if_present() -> None:
    env_file = ROOT / ".env"
    if not env_file.exists():
        return
    for ln in env_file.read_text(encoding="utf-8").splitlines():
        ln = ln.strip()
        if not ln or ln.startswith("#") or "=" not in ln:
            continue
        k, v = ln.split("=", 1)
        os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))


def get_turso_creds() -> tuple[str, str]:
    load_dotenv_if_present()
    url = (os.environ.get("TURSO_DATABASE_URL") or "").strip()
    token = (os.environ.get("TURSO_AUTH_TOKEN") or "").strip()
    if not url or not token:
        raise SystemExit("Thiếu TURSO_DATABASE_URL hoặc TURSO_AUTH_TOKEN (đặt trong biến môi trường hoặc file .env).")
    return url, token


def push_local_to_turso(url: str, token: str) -> None:
    if not DB_PATH.exists():
        raise SystemExit(f"Không tìm thấy {DB_PATH}")
    local_conn = sqlite3.connect(str(DB_PATH))
    local_conn.row_factory = sqlite3.Row
    cloud_conn = turso_db.connect_turso(url, token)

    # Khởi tạo schema trên Turso bằng chính init_database() (hoặc sao chép DDL từ SQLite)
    try:
        cloud_conn.execute("PRAGMA foreign_keys = OFF")
        schema_rows = local_conn.execute(
            "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND sql IS NOT NULL"
        ).fetchall()
        for r in schema_rows:
            ddl = r["sql"].replace("CREATE TABLE ", "CREATE TABLE IF NOT EXISTS ", 1)
            cloud_conn.execute(ddl)

        # Đảm bảo tồn tại bảng snapshot_blobs để backup trên Cloud không bao giờ mất
        cloud_conn.execute(
            "CREATE TABLE IF NOT EXISTS snapshot_blobs (snapshot_id TEXT PRIMARY KEY, filename TEXT NOT NULL, payload_json TEXT NOT NULL, created_at TEXT NOT NULL)"
        )

        existing_local_tables = {r["name"] for r in schema_rows}
        print("=== ĐANG ĐẨY DỮ LIỆU TỪ MÁY LÊN TURSO CLOUD ===")
        for tbl in TABLES_ORDER:
            if tbl not in existing_local_tables:
                continue
            rows = local_conn.execute(f"SELECT * FROM {tbl}").fetchall()
            cloud_conn.execute(f"DELETE FROM {tbl}")
            if rows:
                cols = list(rows[0].keys())
                placeholders = ",".join("?" for _ in cols)
                sql = f"INSERT OR REPLACE INTO {tbl} ({','.join(cols)}) VALUES ({placeholders})"
                cloud_conn.executemany(sql, [tuple(rw[c] for c in cols) for rw in rows])
            remote_cnt = cloud_conn.execute(f"SELECT COUNT(*) AS c FROM {tbl}").fetchone()["c"]
            mark = "OK" if remote_cnt == len(rows) else "LECH!"
            print(f"  [{mark}] {tbl:18s}: local={len(rows):4d} -> cloud={remote_cnt:4d}")
            if remote_cnt != len(rows):
                raise RuntimeError(f"Số dòng bảng {tbl} không khớp sau khi đẩy!")

        # Đồng bộ thêm nội dung file JSON trong snapshots/ vào snapshot_blobs trên Cloud
        snap_rows = local_conn.execute("SELECT id, filename, created_at FROM snapshots").fetchall()
        blob_added = 0
        for sr in snap_rows:
            fp = ROOT / "snapshots" / sr["filename"]
            if fp.exists():
                cloud_conn.execute(
                    "INSERT OR REPLACE INTO snapshot_blobs (snapshot_id, filename, payload_json, created_at) VALUES (?, ?, ?, ?)",
                    (sr["id"], sr["filename"], fp.read_text(encoding="utf-8"), sr["created_at"]),
                )
                blob_added += 1
        cloud_conn.execute("PRAGMA foreign_keys = ON")
        cloud_conn.commit()
        print(f"\n[HOÀN TẤT] Đã đồng bộ an toàn lên Turso Cloud (+{blob_added} bản sao lưu JSON lưu vĩnh viễn trong DB Cloud)!")
    finally:
        local_conn.close()
        cloud_conn.close()


def pull_turso_backup(url: str, token: str, overwrite_local: bool = False) -> None:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    dst_path = DB_PATH if overwrite_local else (BACKUP_DIR / f"turso_backup_{ts}.db")
    if overwrite_local and DB_PATH.exists():
        safety = BACKUP_DIR / f"local_before_pull_{ts}.db"
        sc = sqlite3.connect(str(DB_PATH))
        dc = sqlite3.connect(str(safety))
        sc.backup(dc)
        dc.close()
        sc.close()
        print(f"[AN TOÀN] Đã lưu bản local cũ tại: {safety}")

    cloud_conn = turso_db.connect_turso(url, token)
    dst_conn = sqlite3.connect(str(dst_path))
    try:
        ddl_rows = cloud_conn.execute(
            "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND sql IS NOT NULL"
        ).fetchall()
        dst_conn.execute("PRAGMA foreign_keys = OFF")
        print(f"=== ĐANG TẢI SAO LƯU TỪ TURSO CLOUD -> {dst_path.name} ===")
        for r in ddl_rows:
            tbl = r["name"]
            ddl = r["sql"].replace("CREATE TABLE ", "CREATE TABLE IF NOT EXISTS ", 1)
            dst_conn.execute(ddl)
            dst_conn.execute(f"DELETE FROM {tbl}")
            rows = cloud_conn.execute(f"SELECT * FROM {tbl}").fetchall()
            if rows:
                cols = list(rows[0].keys())
                placeholders = ",".join("?" for _ in cols)
                dst_conn.executemany(
                    f"INSERT OR REPLACE INTO {tbl} ({','.join(cols)}) VALUES ({placeholders})",
                    [tuple(rw[c] for c in cols) for rw in rows],
                )
            print(f"  [OK] {tbl:18s}: {len(rows):4d} dòng")
        dst_conn.execute("PRAGMA foreign_keys = ON")
        dst_conn.commit()
        integ = dst_conn.execute("PRAGMA integrity_check").fetchone()[0]
        print(f"\n[HOÀN TẤT] File sao lưu: {dst_path} | integrity_check = {integ}")
    finally:
        dst_conn.close()
        cloud_conn.close()


def main() -> None:
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--push", action="store_true", help="Đẩy dữ liệu từ máy lên Turso Cloud")
    group.add_argument("--pull", action="store_true", help="Kéo bản sao lưu từ Turso Cloud về thư mục backups/")
    parser.add_argument("--overwrite-local", action="store_true", help="Ghi đè data/farm_management.db (tự lưu bản cũ trước)")
    args = parser.parse_args()
    url, token = get_turso_creds()
    if args.push:
        push_local_to_turso(url, token)
    else:
        pull_turso_backup(url, token, overwrite_local=args.overwrite_local)


if __name__ == "__main__":
    main()
