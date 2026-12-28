# -*- coding: utf-8 -*-
"""
Trình theo dõi & tự động sao lưu Turso Cloud về máy tính sau MỖI THAY ĐỔI DỮ LIỆU (v6.10.1)
- Hoạt động 2 chiều:
  1. Nếu người dùng sửa trên ĐIỆN THOẠI / Render Cloud (https://trang-trai-tp.onrender.com)
     -> Watcher phát hiện audit_log (MAX(id), COUNT(*)) hoặc số bản ghi chính thay đổi -> tự kéo backup về backups/!
  2. Nếu người dùng sửa trên MÁY TÍNH (http://127.0.0.1:8686)
     -> app.py gọi trigger_immediate_pull() (hoặc watcher cũng bắt được ngay sau <= 60s).
- An toàn & gọn ổ đĩa:
  * Chỉ ĐỌC trên Turso Cloud (SELECT), KHÔNG ghi/xóa bất kỳ dữ liệu nào trên Cloud.
  * KHÔNG ghi đè data/farm_management.db (lưu an toàn tại backups/turso_backup_*.db & backups/latest_turso_backup.db).
  * Tự kiểm tra PRAGMA integrity_check = ok trước khi xác nhận thành công.
  * Giữ tối đa --keep 30 bản mới nhất (tự dọn bản cũ).
  * Chạy 1 lần kiểm tra nhanh với --once, hoặc chạy nền liên tục với --interval 60.
"""

from __future__ import annotations

import argparse
import json
import logging
import os
import shutil
import sqlite3
import sys
import time
from datetime import datetime
from pathlib import Path
from typing import Dict, Tuple

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

import turso_db
from scripts import sync_db_to_turso as sync_mod

BACKUP_DIR = ROOT / "backups"
STATE_FILE = BACKUP_DIR / "auto_backup_state.json"
LOG_FILE = BACKUP_DIR / "auto_backup.log"
LOCK_FILE = BACKUP_DIR / "auto_backup.lock"


def setup_logger() -> logging.Logger:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    log = logging.getLogger("tp_auto_backup")
    if not log.handlers:
        log.setLevel(logging.INFO)
        fmt = logging.Formatter("%(asctime)s [%(levelname)s] %(message)s")
        fh = logging.FileHandler(LOG_FILE, encoding="utf-8")
        fh.setFormatter(fmt)
        log.addHandler(fh)
        if sys.stdout is not None:
            sh = logging.StreamHandler(sys.stdout)
            sh.setFormatter(fmt)
            log.addHandler(sh)
    return log


def load_state() -> Dict:
    if STATE_FILE.exists():
        try:
            data = json.loads(STATE_FILE.read_text(encoding="utf-8"))
            if isinstance(data, dict):
                return data
        except Exception:
            pass
    return {}


def save_state(state: Dict) -> None:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    STATE_FILE.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")


def get_cloud_fingerprint(url: str, token: str) -> str:
    """Lấy dấu vân tay siêu nhẹ của dữ liệu trên Turso Cloud (1 HTTP request duy nhất)."""
    conn = turso_db.connect_turso(url, token, timeout=15.0)
    try:
        results = conn.batch_select([
            ("SELECT COALESCE(MAX(id), 0) AS max_id, COUNT(*) AS cnt FROM audit_log", ()),
            ("SELECT COUNT(*) AS c, COALESCE(MAX(updated_at), '') AS u FROM expenses", ()),
            ("SELECT COUNT(*) AS c, COALESCE(MAX(updated_at), '') AS u FROM harvests", ()),
            ("SELECT COUNT(*) AS c, COALESCE(MAX(updated_at), '') AS u FROM plots", ()),
            ("SELECT COUNT(*) AS c, COALESCE(MAX(updated_at), '') AS u FROM plot_rows", ()),
            ("SELECT COUNT(*) AS c FROM snapshots", ()),
            ("SELECT COUNT(*) AS c FROM custom_trees", ()),
            ("SELECT COUNT(*) AS c FROM categories", ()),
            ("SELECT COUNT(*) AS c, COALESCE(MAX(updated_at), '') AS u FROM material_purchases", ()),
            ("SELECT COUNT(*) AS c, COALESCE(MAX(updated_at), '') AS u FROM material_issues", ()),
            ("SELECT COUNT(*) AS c FROM asset_events", ()),
        ])
        parts = []
        for r in results:
            row = r[0] if r else None
            if row is None:
                parts.append("0")
            else:
                parts.append(":".join(str(v) for v in row))
        return "|".join(parts)
    finally:
        conn.close()


def prune_old_backups(keep: int, log: logging.Logger) -> int:
    files = sorted(BACKUP_DIR.glob("turso_backup_*.db"), key=lambda p: p.stat().st_mtime)
    removed = 0
    for old in files[:-max(1, keep)]:
        try:
            old.unlink()
            removed += 1
        except Exception as exc:
            log.warning("Không xóa được bản cũ %s: %s", old.name, exc)
    return removed


def pull_and_verify(url: str, token: str, keep: int, log: logging.Logger, fingerprint: str = "") -> Path:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    ts = datetime.now().strftime("%Y%m%d_%H%M%S")
    dst_path = BACKUP_DIR / f"turso_backup_{ts}.db"
    tmp_path = BACKUP_DIR / f".tmp_pull_{ts}.db"

    cloud_conn = turso_db.connect_turso(url, token, timeout=25.0)
    dst_conn = sqlite3.connect(str(tmp_path))
    try:
        ddl_rows = cloud_conn.execute(
            "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND sql IS NOT NULL"
        ).fetchall()
        dst_conn.execute("PRAGMA foreign_keys = OFF")
        total_rows = 0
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
                total_rows += len(rows)
        dst_conn.execute("PRAGMA foreign_keys = ON")
        dst_conn.commit()
        integ = dst_conn.execute("PRAGMA integrity_check").fetchone()[0]
        if integ != "ok":
            raise RuntimeError(f"Kiểm tra integrity_check thất bại: {integ}")
    except Exception:
        dst_conn.close()
        cloud_conn.close()
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
        raise
    else:
        dst_conn.close()
        cloud_conn.close()

    shutil.move(str(tmp_path), str(dst_path))
    latest_copy = BACKUP_DIR / "latest_turso_backup.db"
    try:
        shutil.copy2(dst_path, latest_copy)
    except Exception as exc:
        log.warning("Không cập nhật được latest_turso_backup.db: %s", exc)

    removed = prune_old_backups(keep, log)
    save_state({
        "last_fingerprint": fingerprint,
        "last_backup_file": dst_path.name,
        "last_backup_at": datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
        "last_total_rows": total_rows,
        "integrity": "ok",
    })
    log.info("SAO LƯU TỰ ĐỘNG THÀNH CÔNG: %s (%d dòng, integrity=ok, dọn %d bản cũ)", dst_path.name, total_rows, removed)
    return dst_path


def run_once(url: str, token: str, keep: int, force: bool, log: logging.Logger) -> Tuple[bool, str]:
    fp = get_cloud_fingerprint(url, token)
    st = load_state()
    if not force and st.get("last_fingerprint") == fp and st.get("last_backup_file"):
        return False, "Không có thay đổi mới trên Turso Cloud."
    dst = pull_and_verify(url, token, keep, log, fingerprint=fp)
    return True, str(dst)


def is_pid_alive(pid: int) -> bool:
    if pid <= 0:
        return False
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def acquire_single_instance_lock() -> bool:
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    if LOCK_FILE.exists():
        try:
            old_pid = int(LOCK_FILE.read_text(encoding="utf-8").strip())
            if old_pid != os.getpid() and is_pid_alive(old_pid):
                return False
        except Exception:
            pass
    LOCK_FILE.write_text(str(os.getpid()), encoding="utf-8")
    return True


def main() -> None:
    parser = argparse.ArgumentParser(description="Tự động sao lưu Turso Cloud về máy tính sau mỗi thay đổi dữ liệu")
    parser.add_argument("--once", action="store_true", help="Kiểm tra 1 lần rồi thoát (nếu có thay đổi mới thì tải về)")
    parser.add_argument("--force", action="store_true", help="Bắt buộc tải bản sao lưu mới ngay cả khi không đổi fingerprint")
    parser.add_argument("--interval", type=int, default=60, help="Chu kỳ kiểm tra thay đổi từ điện thoại/Cloud (giây, mặc định 60)")
    parser.add_argument("--keep", type=int, default=30, help="Số bản sao lưu tối đa giữ lại trong backups/ (mặc định 30)")
    args = parser.parse_args()

    log = setup_logger()
    sync_mod.load_dotenv_if_present()
    url = (os.environ.get("TURSO_DATABASE_URL") or "").strip()
    token = (os.environ.get("TURSO_AUTH_TOKEN") or "").strip()
    if not url or not token:
        log.warning("Chưa cấu hình TURSO_DATABASE_URL/TURSO_AUTH_TOKEN trong .env — thoát.")
        return

    if args.once:
        try:
            did, info = run_once(url, token, args.keep, args.force, log)
            if not did:
                log.info(info)
        except Exception as exc:
            log.error("Lỗi kiểm tra/sao lưu tự động: %s", exc)
            raise SystemExit(1)
        return

    if not acquire_single_instance_lock():
        log.info("Đã có 1 tiến trình watcher khác đang chạy — thoát để tránh trùng lặp.")
        return

    interval = max(20, int(args.interval))
    log.info("Khởi động watcher tự động sao lưu Turso Cloud (chu kỳ %ds, giữ %d bản mới nhất).", interval, args.keep)
    try:
        while True:
            try:
                run_once(url, token, args.keep, False, log)
            except Exception as exc:
                log.error("Lỗi vòng kiểm tra Turso Cloud: %s", exc)
            time.sleep(interval)
    except KeyboardInterrupt:
        log.info("Dừng watcher.")
    finally:
        try:
            if LOCK_FILE.exists() and LOCK_FILE.read_text(encoding="utf-8").strip() == str(os.getpid()):
                LOCK_FILE.unlink(missing_ok=True)
        except Exception:
            pass


if __name__ == "__main__":
    main()
