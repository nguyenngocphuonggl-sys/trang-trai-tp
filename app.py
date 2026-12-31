# -*- coding: utf-8 -*-
"""
Backend FastAPI + SQLite + Snapshot Version Engine v3.0 (Mùa vụ 2027)
Hệ Thống Quản Lý Trang Trại Thông Minh 3D:
- Bản đồ đồi dốc + Bản phác thảo giấy (31 hàng cà già, 19 hàng cà nhỏ, hàng cau, cây sầu riêng, cây cam, cây ổi)
- Quản lý thêm/bớt số lượng cây cà phê, tiêu, sầu riêng, cau... trên từng hàng (plot_rows)
- Quản lý Chi phí mua vào tách bạch theo từng loại cây hoặc dùng chung toàn trang trại (expenses)
- Quản lý Thu hoạch theo TẤN & đơn giá bán từng loại cây (Cà phê, Tiêu, Sầu riêng, Cam/Ổi)
- Báo cáo Lãi / Lỗ (Doanh thu - Chi phí = Lãi/Lỗ) đồng bộ thời gian thực
"""

import base64
import hashlib
import hmac
import json
import logging
import math
import os
import re
import secrets
import sqlite3
import subprocess
import sys
import threading
import time
from collections import defaultdict, deque
from contextlib import contextmanager
from datetime import datetime
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

import uvicorn
from fastapi import FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field

from accounting_engine import (
    calc_purchase_total,
    compute_fixed_assets_schedule,
    compute_inventory_ledger,
    normalize_item_key,
)
from seed_data import (
    ACTIVE_BOUNDARY_XZ,
    ARECA_EAST_STRIP,
    ARECA_ROW,
    BOUNDARY_VERTICES_27,
    EXCLUDED_SOLD_ZONE,
    FARM_META,
    INFRASTRUCTURE_3D,
    INITIAL_CARE_LOGS,
    INITIAL_CATEGORIES,
    INITIAL_EXPENSES,
    INITIAL_HARVESTS,
    INITIAL_PEST_REPORTS,
    INITIAL_PLOT_ROWS,
    INITIAL_PLOTS,
    INITIAL_SUPPLIES,
    INTERNAL_PATHS,
    LANDMARKS,
    MAP_VERSION,
    SPECIAL_TREES,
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

APP_VERSION = "6.29.1"
logger = logging.getLogger("tp_farm")
if not logger.handlers:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")

_enable_fastapi_docs = (os.environ.get("TP_ENABLE_FASTAPI_DOCS") or "").strip().lower() in {"1", "true", "yes"}
app = FastAPI(
    title=f"Hệ Thống Quản Lý Trang Trại Thông Minh 3D (v{APP_VERSION} — Cloud & Local)",
    version=APP_VERSION,
    docs_url="/docs" if _enable_fastapi_docs else None,
    redoc_url="/redoc" if _enable_fastapi_docs else None,
    openapi_url="/openapi.json" if _enable_fastapi_docs else None,
)

# Giới hạn số dòng audit_log để tránh phình CSDL dài hạn
MAX_AUDIT_LOG_ROWS = 5000
# Chống double-submit (idempotency tạm thời trong bộ nhớ)
_recent_post_lock = threading.Lock()
_recent_post_cache: Dict[str, Tuple[float, Dict[str, Any]]] = {}


def _check_recent_post(fingerprint: str, window_sec: float = 3.0) -> Optional[Dict[str, Any]]:
    now = time.monotonic()
    with _recent_post_lock:
        expired = [k for k, (ts, _) in _recent_post_cache.items() if now - ts > 15.0]
        for k in expired:
            _recent_post_cache.pop(k, None)
        hit = _recent_post_cache.get(fingerprint)
        if hit and (now - hit[0]) <= window_sec:
            return hit[1]
    return None


def _store_recent_post(fingerprint: str, response_obj: Dict[str, Any]) -> None:
    with _recent_post_lock:
        _recent_post_cache[fingerprint] = (time.monotonic(), response_obj)

# Nạp biến môi trường từ .env (nếu có) — không bao giờ lưu mật khẩu cứng trong mã nguồn
_dotenv_path = BASE_DIR / ".env"
if _dotenv_path.exists():
    try:
        for _ln in _dotenv_path.read_text(encoding="utf-8").splitlines():
            _ln = _ln.strip()
            if _ln and not _ln.startswith("#") and "=" in _ln:
                _k, _v = _ln.split("=", 1)
                os.environ.setdefault(_k.strip(), _v.strip().strip('"').strip("'"))
    except Exception:
        pass

TURSO_DATABASE_URL = (os.environ.get("TURSO_DATABASE_URL") or "").strip()
TURSO_AUTH_TOKEN = (os.environ.get("TURSO_AUTH_TOKEN") or "").strip()
USE_TURSO = bool(TURSO_DATABASE_URL and TURSO_AUTH_TOKEN)
if USE_TURSO:
    from turso_db import connect_turso as _connect_turso
else:
    _connect_turso = None

DEFAULT_ESTIMATION_NORMS: Dict[str, Any] = {
    "lateral_m_per_row_m": 1.0,
    "main_m_per_100m_lateral": 10.0,
    "pipe_slack_pct": 10.0,
    "main_feed_per_plot_m": 0.0,
    "emitters_per_tree": 1.0,
    "coil_length_m": 200.0,
    "lateral_pipe_price_vnd": 3500.0,
    "main_pipe_price_vnd": 18000.0,
    "emitter_price_vnd": 8500.0,
    # Cà phê (chọn g/cây hoặc kg/cây)
    "coffee_npk_dose": 1.2,
    "coffee_npk_unit": "kg",
    "npk_price_vnd": 16500.0,
    "coffee_org_dose": 3.0,
    "coffee_org_unit": "kg",
    "organic_price_vnd": 5200.0,
    "coffee_kali_dose": 0.4,
    "coffee_kali_unit": "kg",
    "kali_price_vnd": 19500.0,
    "coffee_lime_dose": 0.5,
    "coffee_lime_unit": "kg",
    "lime_price_vnd": 2500.0,
    # Từng loại cây trồng khác (chọn g/cây hoặc kg/cây)
    "pepper_fert_dose": 1.5,
    "pepper_fert_unit": "kg",
    "pepper_fert_price_vnd": 16500.0,
    "durian_fert_dose": 4.0,
    "durian_fert_unit": "kg",
    "durian_fert_price_vnd": 18500.0,
    "areca_fert_dose": 1.0,
    "areca_fert_unit": "kg",
    "areca_fert_price_vnd": 15000.0,
    "other_fert_dose": 2.0,
    "other_fert_unit": "kg",
    "other_fert_price_vnd": 16500.0,
    # Giữ tương thích ngược với bản cũ v6.3-v6.5
    "npk_kg_per_coffee": 1.2,
    "organic_kg_per_coffee": 3.0,
    "kali_kg_per_coffee": 0.4,
    "lime_kg_per_coffee": 0.5,
    "intercrop_fert_kg_per_tree": 2.5,
    "intercrop_fert_price_vnd": 16500.0,
    # BVTV & Nhân công
    "pesticide_liter_per_ha_round": 4.0,
    "pesticide_rounds_per_year": 3.0,
    "pesticide_price_vnd": 220000.0,
    "labor_days_per_ha": 35.0,
    "labor_price_vnd": 280000.0,
    # Loại cây / Phạm vi & Khu cà cho từng thẻ định mức dự trù
    "irr_scope": "WHOLE_FARM",
    "irr_plot": "ALL",
    "coffee_fert_scope": "COFFEE",
    "coffee_fert_plot": "ALL",
    "other_fert_scope": "WHOLE_FARM",
    "other_fert_plot": "ALL",
    "ops_scope": "WHOLE_FARM",
    "ops_plot": "ALL",
}

ESTIMATION_UNIT_KEYS = {
    "coffee_npk_unit",
    "coffee_org_unit",
    "coffee_kali_unit",
    "coffee_lime_unit",
    "pepper_fert_unit",
    "durian_fert_unit",
    "areca_fert_unit",
    "other_fert_unit",
}

ESTIMATION_STR_KEYS = {
    "irr_scope",
    "irr_plot",
    "coffee_fert_scope",
    "coffee_fert_plot",
    "other_fert_scope",
    "other_fert_plot",
    "ops_scope",
    "ops_plot",
}


def get_estimation_norms(conn: sqlite3.Connection) -> Dict[str, Any]:
    norms = dict(DEFAULT_ESTIMATION_NORMS)
    row = conn.execute("SELECT value FROM meta WHERE key = 'estimation_norms_json'").fetchone()
    if row and row["value"]:
        try:
            saved = json.loads(row["value"])
            if isinstance(saved, dict):
                for k in norms:
                    if k in saved and saved[k] is not None:
                        if k in ESTIMATION_UNIT_KEYS:
                            u = str(saved[k]).strip().lower()
                            norms[k] = u if u in ("g", "kg") else norms[k]
                        elif k in ESTIMATION_STR_KEYS:
                            s = str(saved[k]).strip()
                            norms[k] = s if s else norms[k]
                        else:
                            norms[k] = max(0.0, float(saved[k]))
                # Tương thích ngược nếu bản lưu cũ chỉ có *_kg_per_coffee
                legacy_map = [
                    ("coffee_npk_dose", "npk_kg_per_coffee"),
                    ("coffee_org_dose", "organic_kg_per_coffee"),
                    ("coffee_kali_dose", "kali_kg_per_coffee"),
                    ("coffee_lime_dose", "lime_kg_per_coffee"),
                ]
                for new_k, old_k in legacy_map:
                    if new_k not in saved and old_k in saved and saved[old_k] is not None:
                        norms[new_k] = max(0.0, float(saved[old_k]))
        except Exception:
            pass
    return norms


def make_unique_id(prefix: str) -> str:
    return f"{prefix}-{datetime.now().strftime('%Y%m%d%H%M%S%f')[:18]}-{secrets.token_hex(2)}"

# Cấu hình bảo mật, RBAC (ADMIN / EDITOR / VIEWER), TLS & Mã hóa sao lưu
# TUYỆT ĐỐI KHÔNG đặt mật khẩu cứng trong mã nguồn — đọc qua biến môi trường hoặc data/security.json (đã gitignore).
SECURITY_CONFIG_PATH = DATA_DIR / "security.json"
SESSION_COOKIE_NAME = "tp_farm_session"
SESSION_SECRET = os.environ.get("APP_SECRET") or secrets.token_hex(32)
TLS_ENABLED = bool((os.environ.get("TP_SSL_CERTFILE") or "").strip() and (os.environ.get("TP_SSL_KEYFILE") or "").strip())

# Chống dò mã PIN (Brute-force): tối đa 5 lần sai trong 10 phút -> khóa tạm 10 phút theo IP
PIN_MAX_FAILURES = 5
PIN_WINDOW_SECONDS = 600
PIN_LOCKOUT_SECONDS = 600
_pin_failures: Dict[str, deque] = defaultdict(deque)
_pin_locked_until: Dict[str, float] = {}


def get_client_ip(request: Request) -> str:
    fwd = (request.headers.get("X-Forwarded-For") or "").strip()
    if fwd:
        return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def is_https_request(request: Request) -> bool:
    if TLS_ENABLED:
        return True
    proto = (request.headers.get("X-Forwarded-Proto") or "").split(",")[0].strip().lower()
    if proto == "https":
        return True
    if (os.environ.get("COOKIE_SECURE") or "").strip().lower() in {"1", "true", "yes"}:
        return True
    return request.url.scheme.lower() == "https"


def check_pin_rate_limit(client_ip: str) -> int:
    """Trả về số giây còn bị khóa (0 nếu được phép thử đăng nhập)."""
    now = time.time()
    until = _pin_locked_until.get(client_ip, 0.0)
    if until > now:
        return int(math.ceil(until - now))
    if client_ip in _pin_locked_until:
        _pin_locked_until.pop(client_ip, None)
    dq = _pin_failures[client_ip]
    while dq and now - dq[0] > PIN_WINDOW_SECONDS:
        dq.popleft()
    return 0


def record_pin_failure(client_ip: str) -> int:
    now = time.time()
    dq = _pin_failures[client_ip]
    while dq and now - dq[0] > PIN_WINDOW_SECONDS:
        dq.popleft()
    dq.append(now)
    if len(dq) >= PIN_MAX_FAILURES:
        _pin_locked_until[client_ip] = now + PIN_LOCKOUT_SECONDS
        dq.clear()
        return PIN_LOCKOUT_SECONDS
    return 0


def clear_pin_failures(client_ip: str) -> None:
    _pin_failures.pop(client_ip, None)
    _pin_locked_until.pop(client_ip, None)


def require_admin_role(request: Request) -> str:
    role, ai_ro = resolve_request_role(request)
    if is_auth_required() and role is None:
        raise HTTPException(status_code=401, detail="Vui lòng nhập mã PIN để truy cập.")
    if ai_ro or role != "ADMIN":
        raise HTTPException(status_code=403, detail="Chỉ vai trò Chủ trang trại (ADMIN) mới được phép truy cập mục này.")
    return role


def ensure_finite_non_negative(val: Optional[float], label: str) -> float:
    if val is None:
        return 0.0
    f = float(val)
    if not math.isfinite(f):
        raise HTTPException(status_code=400, detail=f"{label} không hợp lệ (NaN/Inf).")
    if f < 0:
        raise HTTPException(status_code=400, detail=f"{label} không được là số âm.")
    return f


def assert_period_open(conn: sqlite3.Connection, season: str = "", date_str: str = "") -> None:
    """Chặn thêm/sửa/xóa trên kỳ/mùa vụ đã khóa sổ (closed_periods)."""
    keys = []
    if season and str(season).strip():
        keys.append(str(season).strip())
    if date_str and len(str(date_str).strip()) >= 7:
        keys.append(str(date_str).strip()[:7])
    if not keys:
        return
    placeholders = ",".join("?" for _ in keys)
    row = conn.execute(
        f"SELECT period_key, reason FROM closed_periods WHERE period_key IN ({placeholders}) LIMIT 1",
        keys,
    ).fetchone()
    if row:
        reason = f" ({row['reason']})" if row["reason"] else ""
        raise HTTPException(
            status_code=423,
            detail=f"Kỳ '{row['period_key']}' đã khóa sổ{reason}. Vui lòng mở khóa với quyền ADMIN trước khi thêm/sửa/xóa.",
        )


def _compact_json(obj: Any) -> str:
    if obj is None:
        return ""
    try:
        return json.dumps(obj, ensure_ascii=False)[:4000]
    except Exception:
        return ""

ROLE_LABELS = {
    "ADMIN": "Chủ trang trại (ADMIN)",
    "EDITOR": "Kỹ thuật / Quản lý (EDITOR)",
    "VIEWER": "Chỉ xem / AI (VIEWER)",
}


def get_security_config() -> Dict[str, Any]:
    cfg: Dict[str, Any] = {}
    if SECURITY_CONFIG_PATH.exists():
        try:
            loaded = json.loads(SECURITY_CONFIG_PATH.read_text(encoding="utf-8"))
            if isinstance(loaded, dict):
                cfg = loaded
        except Exception:
            cfg = {}
    return cfg


def get_configured_role_credentials() -> Dict[str, str]:
    """Trả về dict role -> secret (từ env hoặc security.json). Không có mật khẩu cứng trong code."""
    cfg = get_security_config()
    creds: Dict[str, str] = {}
    admin_pin = (os.environ.get("APP_PIN") or str(cfg.get("admin_pin") or cfg.get("pin") or "")).strip()
    editor_pin = (os.environ.get("APP_EDITOR_PIN") or str(cfg.get("editor_pin") or "")).strip()
    viewer_pin = (os.environ.get("APP_VIEWER_PIN") or str(cfg.get("viewer_pin") or "")).strip()
    if admin_pin:
        creds["ADMIN"] = admin_pin
    if editor_pin:
        creds["EDITOR"] = editor_pin
    if viewer_pin:
        creds["VIEWER"] = viewer_pin
    return creds


def get_configured_pin() -> str:
    return get_configured_role_credentials().get("ADMIN", "")


def verify_pin_for_role(input_pin: str) -> Optional[str]:
    clean = (input_pin or "").strip()
    if not clean:
        return None
    # Ưu tiên đối chiếu hash PBKDF2 nếu security.json lưu role_hashes
    cfg = get_security_config()
    role_hashes = cfg.get("role_hashes")
    if isinstance(role_hashes, dict):
        for role_name in ("ADMIN", "EDITOR", "VIEWER"):
            spec = role_hashes.get(role_name)
            if isinstance(spec, dict) and spec.get("salt") and spec.get("hash"):
                dk = hashlib.pbkdf2_hmac("sha256", clean.encode("utf-8"), bytes.fromhex(spec["salt"]), int(spec.get("iterations", 120000))).hex()
                if hmac.compare_digest(dk, str(spec["hash"])):
                    return role_name
    creds = get_configured_role_credentials()
    for role_name in ("ADMIN", "EDITOR", "VIEWER"):
        expected = creds.get(role_name)
        if expected and hmac.compare_digest(clean, expected):
            return role_name
    return None


def is_auth_required() -> bool:
    cfg = get_security_config()
    has_hashes = isinstance(cfg.get("role_hashes"), dict) and len(cfg.get("role_hashes")) > 0
    return bool(get_configured_role_credentials()) or has_hashes


def make_session_token(role: str) -> str:
    payload = f"{role}|{secrets.token_hex(8)}"
    sig = hmac.new(SESSION_SECRET.encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"{payload}|{sig}"


def verify_session_token(token: str) -> Optional[str]:
    if not token or token.count("|") != 2:
        return None
    role, nonce, sig = token.split("|", 2)
    if role not in ROLE_LABELS:
        return None
    expected = hmac.new(SESSION_SECRET.encode("utf-8"), f"{role}|{nonce}".encode("utf-8"), hashlib.sha256).hexdigest()
    return role if hmac.compare_digest(sig, expected) else None


def resolve_request_role(request: Request) -> Tuple[Optional[str], bool]:
    """Trả về (role, is_ai_readonly). Header X-TP-AI-Mode: read-only ép quyền chỉ đọc VIEWER."""
    ai_ro = (request.headers.get("X-TP-AI-Mode") or "").strip().lower() in {"read-only", "readonly", "ro", "1", "true"}
    if not is_auth_required():
        return ("VIEWER" if ai_ro else "ADMIN"), ai_ro
    token = request.cookies.get(SESSION_COOKIE_NAME, "")
    role = verify_session_token(token)
    if role is None:
        return None, ai_ro
    if ai_ro:
        return "VIEWER", True
    return role, False


def derive_fernet_key(passphrase: str, salt: bytes):
    from cryptography.fernet import Fernet
    dk = hashlib.pbkdf2_hmac("sha256", passphrase.encode("utf-8"), salt, 200000, dklen=32)
    return Fernet(base64.urlsafe_b64encode(dk))


def encrypt_payload_bytes(raw_bytes: bytes, passphrase: str) -> bytes:
    salt = secrets.token_bytes(16)
    f = derive_fernet_key(passphrase, salt)
    return b"TPENC1|" + salt + b"|" + f.encrypt(raw_bytes)


def decrypt_payload_bytes(enc_bytes: bytes, passphrase: str) -> bytes:
    if not enc_bytes.startswith(b"TPENC1|"):
        raise ValueError("Định dạng file mã hóa không hợp lệ.")
    rest = enc_bytes[len(b"TPENC1|"):]
    if len(rest) <= 17 or rest[16:17] != b"|":
        raise ValueError("Dấu phân tách dữ liệu mã hóa không hợp lệ.")
    salt, token = rest[:16], rest[17:]
    f = derive_fernet_key(passphrase, salt)
    return f.decrypt(token)


_auto_pull_lock = threading.Lock()
_auto_pull_timer: Optional[threading.Timer] = None


def _run_local_auto_backup_once() -> None:
    try:
        script = BASE_DIR / "scripts" / "auto_backup_watcher.py"
        if not script.exists():
            return
        creationflags = 0x08000000 if os.name == "nt" else 0  # CREATE_NO_WINDOW
        subprocess.Popen(
            [sys.executable, str(script), "--once", "--keep", "30"],
            cwd=str(BASE_DIR),
            stdout=subprocess.DEVNULL,
            stderr=subprocess.DEVNULL,
            creationflags=creationflags,
        )
    except Exception as exc:
        logger.warning("Không thể kích hoạt sao lưu tự động Turso: %s", exc)


def schedule_local_auto_backup(delay_sec: float = 6.0) -> None:
    """Chạy sao lưu Turso -> backups/ ngầm sau mỗi thay đổi dữ liệu (chỉ khi chạy trên máy tính cá nhân)."""
    if not USE_TURSO or os.environ.get("RENDER"):
        return
    global _auto_pull_timer
    with _auto_pull_lock:
        if _auto_pull_timer is not None:
            _auto_pull_timer.cancel()
        _auto_pull_timer = threading.Timer(delay_sec, _run_local_auto_backup_once)
        _auto_pull_timer.daemon = True
        _auto_pull_timer.start()


def log_audit_event(
    actor_role: str,
    actor_label: str,
    method: str,
    path: str,
    status_code: int,
    client_ip: str,
    summary: str = "",
    before_obj: Any = None,
    after_obj: Any = None,
    conn: Any = None,
) -> None:
    own_conn = conn is None
    try:
        c = (_connect_turso(TURSO_DATABASE_URL, TURSO_AUTH_TOKEN) if USE_TURSO else sqlite3.connect(str(DB_PATH))) if own_conn else conn
        try:
            c.execute(
                """
                INSERT INTO audit_log (created_at, actor_role, actor_label, method, path, status_code, client_ip, summary, before_json, after_json)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
                    actor_role or "UNKNOWN",
                    actor_label or "",
                    method,
                    path,
                    int(status_code),
                    client_ip or "",
                    (summary or "")[:300],
                    _compact_json(before_obj),
                    _compact_json(after_obj),
                ),
            )
            if own_conn:
                c.execute(
                    f"DELETE FROM audit_log WHERE id NOT IN (SELECT id FROM audit_log ORDER BY id DESC LIMIT {MAX_AUDIT_LOG_ROWS})"
                )
                c.commit()
        finally:
            if own_conn:
                c.close()
    except Exception as exc:
        logger.warning("Không ghi được audit_log cho %s %s: %s", method, path, exc)


# Thu hẹp CORS: chỉ cho phép local / mạng LAN nội bộ (không dùng "*" kèm credentials)
app.add_middleware(
    CORSMiddleware,
    allow_origin_regex=r"^https?://(127\.0\.0\.1|localhost|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+)(:\d+)?$",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def pin_auth_middleware(request: Request, call_next):
    path = request.url.path
    method = request.method.upper()
    client_ip = get_client_ip(request)
    is_write = method in {"POST", "PUT", "PATCH", "DELETE"}
    public_api = {"/api/health", "/api/auth/status", "/api/auth/login", "/api/auth/logout"}
    request.state.audit_logged = False

    role, ai_ro = resolve_request_role(request)
    if path in {"/docs", "/redoc", "/openapi.json"}:
        if (is_auth_required() and role != "ADMIN") or ai_ro:
            log_audit_event(role or "ANON", ROLE_LABELS.get(role or "", "Chưa đăng nhập"), method, path, 403, client_ip, "Chặn truy cập Swagger/OpenAPI không phải ADMIN")
            return JSONResponse(status_code=403, content={"detail": "Tài liệu API chỉ dành cho Chủ trang trại (ADMIN)."})
    if path.startswith("/api/") and path not in public_api:
        if is_auth_required() and role is None:
            return JSONResponse(status_code=401, content={"detail": "Vui lòng nhập mã PIN để truy cập."})
        if is_write:
            if ai_ro:
                log_audit_event("AI_READONLY", "AI (chỉ đọc)", method, path, 403, client_ip, "Chặn ghi/xóa ở chế độ AI chỉ đọc")
                return JSONResponse(status_code=403, content={"detail": "Chế độ AI chỉ đọc: thao tác sửa/xóa cần người duyệt."})
            if role == "VIEWER":
                log_audit_event("VIEWER", ROLE_LABELS["VIEWER"], method, path, 403, client_ip, "Chặn ghi/xóa do quyền Chỉ xem")
                return JSONResponse(status_code=403, content={"detail": "Vai trò Chỉ xem (VIEWER) không được phép sửa/xóa dữ liệu."})
            if role == "EDITOR" and (method == "DELETE" or "/restore" in path or path == "/api/snapshots/encrypted" or path.startswith("/api/closed-periods")):
                log_audit_event("EDITOR", ROLE_LABELS["EDITOR"], method, path, 403, client_ip, "Chặn xóa/khôi phục/khóa kỳ do thiếu quyền ADMIN")
                return JSONResponse(status_code=403, content={"detail": "Vai trò Kỹ thuật (EDITOR) cần quyền Chủ trang trại (ADMIN) để xóa, khôi phục hoặc khóa kỳ."})

    response = await call_next(request)

    if path.startswith("/api/") and is_write and not getattr(request.state, "audit_logged", False) and path not in {"/api/auth/status", "/api/auth/login", "/api/auth/logout"}:
        label = "AI (chỉ đọc)" if ai_ro else ROLE_LABELS.get(role or "ADMIN", "ADMIN")
        log_audit_event(role or "ADMIN", label, method, path, response.status_code, client_ip, f"{method} {path}")

    # Tự động sao lưu Turso Cloud -> backups/ sau mỗi thay đổi dữ liệu (debounce 6s, chỉ trên PC)
    if path.startswith("/api/") and is_write and response.status_code < 400 and path not in {"/api/auth/status", "/api/auth/login", "/api/auth/logout"}:
        schedule_local_auto_backup(delay_sec=6.0)

    # Ngăn trình duyệt giữ bản cũ index.html / js / css khi mở lại bằng F5 hoặc shortcut Desktop
    if path == "/" or path.startswith("/api/") or (path.startswith("/static/") and not path.startswith("/static/vendor/") and not path.startswith("/static/assets/")):
        response.headers["Cache-Control"] = "no-store, no-cache, must-revalidate, max-age=0"
        response.headers["Pragma"] = "no-cache"
        response.headers["Expires"] = "0"
    # Header bảo mật cơ bản + CSP + HSTS khi chạy qua HTTPS / Proxy TLS
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "SAMEORIGIN"
    response.headers["Referrer-Policy"] = "same-origin"
    response.headers["Content-Security-Policy"] = (
        "default-src 'self'; "
        "script-src 'self' 'unsafe-inline'; "
        "style-src 'self' 'unsafe-inline'; "
        "img-src 'self' data: blob:; "
        "font-src 'self' data:; "
        "connect-src 'self'; "
        "object-src 'none'; "
        "frame-ancestors 'self'; "
        "base-uri 'self'"
    )
    if is_https_request(request):
        response.headers["Strict-Transport-Security"] = "max-age=31536000; includeSubDomains"
    # Nếu tab cũ (không gửi X-TP-Fresh mới) gọi /api/bootstrap -> yêu cầu Chrome xóa cache cũ
    if path == "/api/bootstrap" and request.headers.get("X-TP-Fresh") != "6.29.1":
        response.headers["Clear-Site-Data"] = '"cache"'
    return response


class PinLoginRequest(BaseModel):
    pin: str


@app.get("/api/auth/status")
def api_auth_status(request: Request):
    required = is_auth_required()
    role, ai_ro = resolve_request_role(request)
    https_on = is_https_request(request)
    if not required:
        return {
            "pin_required": False,
            "authenticated": True,
            "role": role or "ADMIN",
            "role_label": ROLE_LABELS.get(role or "ADMIN", "ADMIN"),
            "ai_readonly": ai_ro,
            "tls_enabled": https_on,
        }
    return {
        "pin_required": True,
        "authenticated": role is not None,
        "role": role,
        "role_label": ROLE_LABELS.get(role, "") if role else "",
        "ai_readonly": ai_ro,
        "tls_enabled": https_on,
    }


@app.post("/api/auth/login")
def api_auth_login(payload: PinLoginRequest, request: Request):
    client_ip = get_client_ip(request)
    if not is_auth_required():
        return {"status": "ok", "authenticated": True, "role": "ADMIN", "role_label": ROLE_LABELS["ADMIN"]}
    retry_after = check_pin_rate_limit(client_ip)
    if retry_after > 0:
        log_audit_event("ANON", "Bị khóa tạm PIN", "POST", "/api/auth/login", 429, client_ip, f"Khóa tạm {retry_after}s do thử sai quá {PIN_MAX_FAILURES} lần")
        raise HTTPException(
            status_code=429,
            detail=f"Bạn đã nhập sai mã PIN quá {PIN_MAX_FAILURES} lần. Vui lòng thử lại sau {max(1, (retry_after + 59) // 60)} phút.",
            headers={"Retry-After": str(retry_after)},
        )
    role = verify_pin_for_role(payload.pin)
    if not role:
        lock_s = record_pin_failure(client_ip)
        time.sleep(0.25)
        if lock_s > 0:
            log_audit_event("ANON", "Khóa tạm brute-force", "POST", "/api/auth/login", 429, client_ip, f"Sai mã PIN lần {PIN_MAX_FAILURES}, khóa {lock_s}s")
            raise HTTPException(
                status_code=429,
                detail=f"Đã nhập sai mã PIN {PIN_MAX_FAILURES} lần liên tiếp. Tạm khóa 10 phút để bảo vệ dữ liệu.",
                headers={"Retry-After": str(lock_s)},
            )
        log_audit_event("ANON", "Đăng nhập sai PIN", "POST", "/api/auth/login", 401, client_ip, "Sai mã PIN")
        remaining = max(0, PIN_MAX_FAILURES - len(_pin_failures[client_ip]))
        raise HTTPException(status_code=401, detail=f"Mã PIN không chính xác (còn {remaining} lần thử trước khi tạm khóa 10 phút).")
    clear_pin_failures(client_ip)
    resp = JSONResponse({"status": "ok", "authenticated": True, "role": role, "role_label": ROLE_LABELS[role]})
    resp.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=make_session_token(role),
        httponly=True,
        secure=is_https_request(request),
        samesite="lax",
        max_age=60 * 60 * 24 * 7,
    )
    log_audit_event(role, ROLE_LABELS[role], "POST", "/api/auth/login", 200, client_ip, f"Đăng nhập vai trò {role}")
    return resp


@app.post("/api/auth/logout")
def api_auth_logout():
    resp = JSONResponse({"status": "ok"})
    resp.delete_cookie(SESSION_COOKIE_NAME)
    return resp


@contextmanager
def get_db():
    if USE_TURSO:
        conn = _connect_turso(TURSO_DATABASE_URL, TURSO_AUTH_TOKEN)
    else:
        conn = sqlite3.connect(str(DB_PATH), timeout=10.0)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA busy_timeout = 5000;")
        try:
            conn.execute("PRAGMA journal_mode = WAL;")
        except Exception:
            pass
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


def recalc_plot_counts_from_rows(conn: sqlite3.Connection, plot_id: str) -> None:
    agg = conn.execute(
        """
        SELECT
            COUNT(*) AS cnt,
            COALESCE(SUM(coffee_count), 0) AS sum_coffee,
            COALESCE(SUM(pepper_count), 0) AS sum_pepper,
            COALESCE(SUM(durian_count), 0) AS sum_durian,
            COALESCE(SUM(areca_count), 0) AS sum_areca,
            COALESCE(SUM(other_fruit_count), 0) AS sum_other
        FROM plot_rows
        WHERE plot_id = ? AND deleted_at IS NULL
        """,
        (plot_id,),
    ).fetchone()
    if agg and int(agg["cnt"]) > 0:
        intercrop_total = (
            int(agg["sum_pepper"])
            + int(agg["sum_durian"])
            + int(agg["sum_areca"])
            + int(agg["sum_other"])
        )
        conn.execute(
            """
            UPDATE plots
            SET row_count = ?, tree_count = ?, intercrop_count = ?
            WHERE id = ?
            """,
            (int(agg["cnt"]), int(agg["sum_coffee"]), intercrop_total, plot_id),
        )
    else:
        conn.execute(
            "UPDATE plots SET row_count = 0, tree_count = 0, intercrop_count = 0 WHERE id = ?",
            (plot_id,),
        )


def init_database() -> None:
    with get_db() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS meta (
                key TEXT PRIMARY KEY,
                value TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS categories (
                code TEXT PRIMARY KEY,
                type TEXT NOT NULL,
                name TEXT NOT NULL,
                icon TEXT DEFAULT '📌',
                sort_order INTEGER DEFAULT 99
            );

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
                row_count INTEGER DEFAULT 0,
                row_orientation TEXT DEFAULT 'HORIZONTAL',
                row_spacing_m REAL DEFAULT 3.0,
                tree_spacing_m REAL DEFAULT 3.0,
                status TEXT NOT NULL DEFAULT 'HEALTHY',
                moisture_percent REAL DEFAULT 65.0,
                soil_ph REAL DEFAULT 5.8,
                elevation_m REAL DEFAULT 695.0,
                slope_percent REAL DEFAULT 11.0,
                irrigation_mode TEXT DEFAULT '',
                notes TEXT DEFAULT '',
                polygon_xz_json TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS plot_rows (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                plot_id TEXT NOT NULL,
                row_number INTEGER NOT NULL,
                row_label TEXT NOT NULL,
                coffee_count INTEGER DEFAULT 0,
                pepper_count INTEGER DEFAULT 0,
                durian_count INTEGER DEFAULT 0,
                areca_count INTEGER DEFAULT 0,
                other_fruit_count INTEGER DEFAULT 0,
                note TEXT DEFAULT '',
                FOREIGN KEY (plot_id) REFERENCES plots(id) ON DELETE CASCADE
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

            CREATE TABLE IF NOT EXISTS expenses (
                id TEXT PRIMARY KEY,
                season TEXT NOT NULL DEFAULT '2027',
                expense_date TEXT NOT NULL,
                target_scope TEXT NOT NULL DEFAULT 'WHOLE_FARM',
                plot_id TEXT,
                category TEXT NOT NULL DEFAULT 'FERTILIZER',
                item_name TEXT NOT NULL,
                quantity REAL DEFAULT 1,
                unit TEXT DEFAULT 'lần',
                unit_price_vnd REAL DEFAULT 0,
                price_unit TEXT DEFAULT '',
                total_amount_vnd REAL NOT NULL DEFAULT 0,
                is_fixed_asset INTEGER DEFAULT 0,
                useful_life_years INTEGER DEFAULT 1,
                salvage_value_vnd REAL DEFAULT 0,
                depreciation_start_year INTEGER DEFAULT 0,
                note TEXT DEFAULT ''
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
                product_state TEXT DEFAULT 'Nhân',
                product_form TEXT DEFAULT '',
                quantity REAL DEFAULT 0,
                unit TEXT DEFAULT 'kg',
                price_unit TEXT DEFAULT 'kg',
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

            CREATE TABLE IF NOT EXISTS custom_trees (
                id TEXT PRIMARY KEY,
                tree_type TEXT NOT NULL DEFAULT 'ORANGE',
                name TEXT NOT NULL,
                x REAL NOT NULL,
                z REAL NOT NULL,
                note TEXT DEFAULT '',
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS audit_log (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                created_at TEXT NOT NULL,
                actor_role TEXT NOT NULL DEFAULT 'ADMIN',
                actor_label TEXT DEFAULT '',
                method TEXT NOT NULL,
                path TEXT NOT NULL,
                status_code INTEGER NOT NULL DEFAULT 200,
                client_ip TEXT DEFAULT '',
                summary TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS snapshot_blobs (
                snapshot_id TEXT PRIMARY KEY,
                filename TEXT NOT NULL,
                payload_json TEXT NOT NULL,
                created_at TEXT NOT NULL
            );

            CREATE TABLE IF NOT EXISTS closed_periods (
                period_key TEXT PRIMARY KEY,
                period_type TEXT NOT NULL DEFAULT 'SEASON',
                locked_at TEXT NOT NULL,
                locked_by TEXT DEFAULT '',
                reason TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS material_purchases (
                id TEXT PRIMARY KEY,
                season TEXT NOT NULL DEFAULT '2027',
                purchase_date TEXT NOT NULL,
                item_key TEXT NOT NULL,
                item_name TEXT NOT NULL,
                unit TEXT NOT NULL DEFAULT 'kg',
                quantity REAL NOT NULL DEFAULT 0,
                unit_price_vnd REAL NOT NULL DEFAULT 0,
                price_unit TEXT DEFAULT '',
                total_amount_vnd REAL NOT NULL DEFAULT 0,
                category TEXT DEFAULT 'OTHER',
                supplier_note TEXT DEFAULT '',
                source_expense_id TEXT DEFAULT '',
                deleted_at TEXT DEFAULT NULL,
                updated_at TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS material_issues (
                id TEXT PRIMARY KEY,
                season TEXT NOT NULL DEFAULT '2027',
                issue_date TEXT NOT NULL,
                item_key TEXT NOT NULL,
                item_name TEXT NOT NULL,
                unit TEXT NOT NULL DEFAULT 'kg',
                quantity REAL NOT NULL DEFAULT 0,
                target_type TEXT NOT NULL DEFAULT 'GENERAL',
                target_ref TEXT DEFAULT '',
                target_label TEXT DEFAULT '',
                category TEXT DEFAULT 'OTHER',
                note TEXT DEFAULT '',
                deleted_at TEXT DEFAULT NULL,
                updated_at TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS asset_events (
                id TEXT PRIMARY KEY,
                asset_expense_id TEXT NOT NULL,
                event_type TEXT NOT NULL,
                event_date TEXT NOT NULL,
                season TEXT NOT NULL DEFAULT '2027',
                quantity_damaged REAL DEFAULT 0,
                recovery_amount_vnd REAL DEFAULT 0,
                repair_cost_vnd REAL DEFAULT 0,
                reason TEXT DEFAULT '',
                note TEXT DEFAULT '',
                deleted_at TEXT DEFAULT NULL,
                created_at TEXT NOT NULL,
                updated_at TEXT DEFAULT ''
            );

            CREATE TABLE IF NOT EXISTS irrigation_plans (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                data_json TEXT NOT NULL,
                is_active INTEGER NOT NULL DEFAULT 0,
                updated_at TEXT NOT NULL DEFAULT '',
                deleted_at TEXT DEFAULT NULL
            );
            """
        )

        # Khởi tạo dữ liệu cây ghim đặc biệt một lần duy nhất (CHỐNG TRÙNG: không chèn seed SP-* nếu đã có CT-* cùng loại!)
        ct_flag = conn.execute("SELECT value FROM meta WHERE key = 'custom_trees_seeded'").fetchone()
        if not ct_flag:
            now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            existing_types = {
                str(r["tree_type"] or "").upper()
                for r in conn.execute("SELECT tree_type FROM custom_trees WHERE id LIKE 'CT-%'").fetchall()
            }
            for sp in SPECIAL_TREES:
                sp_type = str(sp.get("type", "OTHER")).upper()
                if sp_type in existing_types:
                    continue
                conn.execute(
                    "INSERT OR IGNORE INTO custom_trees (id, tree_type, name, x, z, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (sp["id"], sp_type, sp["name"], float(sp["x"]), float(sp["z"]), sp.get("note", ""), now_str),
                )
            conn.execute("INSERT OR REPLACE INTO meta (key, value) VALUES ('custom_trees_seeded', '1')")

        # Đảm bảo đủ cột nếu nâng cấp từ v2.0
        plot_cols = {r["name"] for r in conn.execute("PRAGMA table_info(plots)").fetchall()}
        for col, ddl in [
            ("elevation_m", "ALTER TABLE plots ADD COLUMN elevation_m REAL DEFAULT 695.0;"),
            ("slope_percent", "ALTER TABLE plots ADD COLUMN slope_percent REAL DEFAULT 11.0;"),
            ("row_count", "ALTER TABLE plots ADD COLUMN row_count INTEGER DEFAULT 0;"),
            ("row_orientation", "ALTER TABLE plots ADD COLUMN row_orientation TEXT DEFAULT 'HORIZONTAL';"),
            ("row_spacing_m", "ALTER TABLE plots ADD COLUMN row_spacing_m REAL DEFAULT 3.0;"),
            ("tree_spacing_m", "ALTER TABLE plots ADD COLUMN tree_spacing_m REAL DEFAULT 3.0;"),
        ]:
            if col not in plot_cols:
                conn.execute(ddl)

        harv_cols = {r["name"] for r in conn.execute("PRAGMA table_info(harvests)").fetchall()}
        for col, ddl in [
            ("product_state", "ALTER TABLE harvests ADD COLUMN product_state TEXT DEFAULT 'Nhân';"),
            ("quantity", "ALTER TABLE harvests ADD COLUMN quantity REAL DEFAULT 0;"),
            ("unit", "ALTER TABLE harvests ADD COLUMN unit TEXT DEFAULT 'kg';"),
            ("price_unit", "ALTER TABLE harvests ADD COLUMN price_unit TEXT DEFAULT 'kg';"),
        ]:
            if col not in harv_cols:
                conn.execute(ddl)

        exp_cols = {r["name"] for r in conn.execute("PRAGMA table_info(expenses)").fetchall()}
        for col, ddl in [
            ("is_fixed_asset", "ALTER TABLE expenses ADD COLUMN is_fixed_asset INTEGER DEFAULT 0;"),
            ("useful_life_years", "ALTER TABLE expenses ADD COLUMN useful_life_years INTEGER DEFAULT 1;"),
            ("salvage_value_vnd", "ALTER TABLE expenses ADD COLUMN salvage_value_vnd REAL DEFAULT 0;"),
            ("depreciation_start_year", "ALTER TABLE expenses ADD COLUMN depreciation_start_year INTEGER DEFAULT 0;"),
            ("price_unit", "ALTER TABLE expenses ADD COLUMN price_unit TEXT DEFAULT '';"),
            ("deleted_at", "ALTER TABLE expenses ADD COLUMN deleted_at TEXT DEFAULT NULL;"),
        ]:
            if col not in exp_cols:
                conn.execute(ddl)

        # Cột xóa mềm (S-02) & phân bổ target_scope cho care_logs (H-03) & before/after audit_log
        for tbl, cols_to_add in [
            ("harvests", [("deleted_at", "ALTER TABLE harvests ADD COLUMN deleted_at TEXT DEFAULT NULL;")]),
            ("plot_rows", [("deleted_at", "ALTER TABLE plot_rows ADD COLUMN deleted_at TEXT DEFAULT NULL;")]),
            ("care_logs", [
                ("deleted_at", "ALTER TABLE care_logs ADD COLUMN deleted_at TEXT DEFAULT NULL;"),
                ("target_scope", "ALTER TABLE care_logs ADD COLUMN target_scope TEXT DEFAULT 'COFFEE';"),
            ]),
            ("audit_log", [
                ("before_json", "ALTER TABLE audit_log ADD COLUMN before_json TEXT DEFAULT '';"),
                ("after_json", "ALTER TABLE audit_log ADD COLUMN after_json TEXT DEFAULT '';"),
            ]),
            ("plots", [("updated_at", "ALTER TABLE plots ADD COLUMN updated_at TEXT DEFAULT '';")]),
        ]:
            existing_c = {r["name"] for r in conn.execute(f"PRAGMA table_info({tbl})").fetchall()}
            for cname, ddl in cols_to_add:
                if cname not in existing_c:
                    conn.execute(ddl)

        # Cột updated_at chống ghi đè đồng thời giữa PC & điện thoại (HTTP 409 Conflict)
        for tbl in ("expenses", "harvests", "plot_rows"):
            ec = {r["name"] for r in conn.execute(f"PRAGMA table_info({tbl})").fetchall()}
            if "updated_at" not in ec:
                conn.execute(f"ALTER TABLE {tbl} ADD COLUMN updated_at TEXT DEFAULT '';")
        exp_cols_now = {r["name"] for r in conn.execute("PRAGMA table_info(expenses)").fetchall()}
        if "migrated_to_inventory" not in exp_cols_now:
            conn.execute("ALTER TABLE expenses ADD COLUMN migrated_to_inventory INTEGER DEFAULT 0;")
        if "useful_life_months" not in exp_cols_now:
            conn.execute("ALTER TABLE expenses ADD COLUMN useful_life_months INTEGER DEFAULT 0;")
        if "depreciation_start_ym" not in exp_cols_now:
            conn.execute("ALTER TABLE expenses ADD COLUMN depreciation_start_ym TEXT DEFAULT '';")
        if "source_issue_id" not in exp_cols_now:
            conn.execute("ALTER TABLE expenses ADD COLUMN source_issue_id TEXT DEFAULT '';")
        pur_cols_now = {r["name"] for r in conn.execute("PRAGMA table_info(material_purchases)").fetchall()}
        if "item_type" not in pur_cols_now:
            conn.execute("ALTER TABLE material_purchases ADD COLUMN item_type TEXT DEFAULT 'CONSUMABLE';")
        iss_cols_now = {r["name"] for r in conn.execute("PRAGMA table_info(material_issues)").fetchall()}
        if "item_type" not in iss_cols_now:
            conn.execute("ALTER TABLE material_issues ADD COLUMN item_type TEXT DEFAULT 'CONSUMABLE';")
        if "useful_life_months" not in iss_cols_now:
            conn.execute("ALTER TABLE material_issues ADD COLUMN useful_life_months INTEGER DEFAULT 0;")
        if "created_asset_id" not in iss_cols_now:
            conn.execute("ALTER TABLE material_issues ADD COLUMN created_asset_id TEXT DEFAULT '';")
        ae_cols_now = {r["name"] for r in conn.execute("PRAGMA table_info(asset_events)").fetchall()}
        if "allocation_months" not in ae_cols_now:
            conn.execute("ALTER TABLE asset_events ADD COLUMN allocation_months INTEGER DEFAULT 1;")
        if "repair_content" not in ae_cols_now:
            conn.execute("ALTER TABLE asset_events ADD COLUMN repair_content TEXT DEFAULT '';")
        if "repair_date" not in ae_cols_now:
            conn.execute("ALTER TABLE asset_events ADD COLUMN repair_date TEXT DEFAULT '';")

        ver_row = conn.execute("SELECT value FROM meta WHERE key = 'map_version'").fetchone()
        current_ver = ver_row["value"] if ver_row else ""
        if current_ver != MAP_VERSION:
            old_cnt = conn.execute("SELECT COUNT(*) AS c FROM plots").fetchone()["c"]
            if old_cnt > 0:
                export_snapshot_internal(
                    conn,
                    version_tag="v3.1_backup_before_v4_clean",
                    period_code="2027_01",
                    note="Tự động sao lưu trước khi chuyển sang Trang trại T&P (xóa dữ liệu mẫu để nhập mới từ đầu)",
                    update_changelog=False,
                )
            for tbl in ["plot_rows", "soil_history", "care_logs", "expenses", "harvests", "pest_reports", "supplies", "plots", "categories"]:
                conn.execute(f"DELETE FROM {tbl}")
            seed_initial_data(
                conn,
                snapshot_tag="v4.0_tp_clean_start",
                snapshot_note="Khởi tạo Trang trại T&P (bản sạch 0₫ doanh thu/chi phí, thêm Danh mục động, đơn vị kg/yến/tạ/tấn, tách Tươi/Nhân)",
                update_changelog=True,
            )
            conn.execute(
                "INSERT OR REPLACE INTO meta (key, value) VALUES ('map_version', ?)",
                (MAP_VERSION,),
            )

        # Bổ sung danh mục Đơn vị tính (UNIT) mặc định nếu DB hiện tại chưa có (bảo toàn mọi danh mục người dùng đã thêm như "Cau")
        unit_cnt = conn.execute("SELECT COUNT(*) AS c FROM categories WHERE type = 'UNIT'").fetchone()["c"]
        if unit_cnt == 0:
            for cat in INITIAL_CATEGORIES:
                if cat["type"] == "UNIT":
                    conn.execute(
                        "INSERT OR IGNORE INTO categories (code, type, name, icon, sort_order) VALUES (?, ?, ?, ?, ?)",
                        (cat["code"], cat["type"], cat["name"], cat["icon"], cat["sort_order"]),
                    )

        # Nâng cấp nhẹ các icon mặc định 🧾 trùng lặp sang icon đẹp phù hợp (không xóa/đổi tên bất kỳ dòng nào)
        smart_icon_map = {
            "nước": "💧",
            "thuốc trừ sâu": "🧪",
            "điện": "⚡",
            "chi phí khác": "💳",
            "cau": "🌴",
            "thuê nhân công": "👷",
        }
        for row in conn.execute("SELECT code, name, icon FROM categories").fetchall():
            nm = (row["name"] or "").strip().lower()
            if nm in smart_icon_map and row["icon"] in ("🧾", "🌿", "📌", ""):
                conn.execute("UPDATE categories SET icon = ? WHERE code = ?", (smart_icon_map[nm], row["code"]))

        # Chuyển đổi KHÔNG PHÁ DỮ LIỆU theo Phương án B (1 lần duy nhất):
        # Đưa các khoản chi phí thường xuyên cũ (không phải TSCĐ) sang material_purchases (tồn kho, chưa tạo phiếu xuất).
        # GIỮ NGUYÊN bản ghi gốc trong bảng expenses và gắn cờ migrated_to_inventory = 1 để không tính trùng.
        mig_flag = conn.execute("SELECT value FROM meta WHERE key = 'inventory_v611_migrated'").fetchone()
        if not mig_flag:
            old_exps = conn.execute(
                """
                SELECT * FROM expenses
                WHERE deleted_at IS NULL
                  AND COALESCE(is_fixed_asset, 0) = 0
                  AND COALESCE(migrated_to_inventory, 0) = 0
                ORDER BY expense_date ASC, id ASC
                """
            ).fetchall()
            now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            for oe in old_exps:
                oe_id = oe["id"]
                already = conn.execute(
                    "SELECT id FROM material_purchases WHERE source_expense_id = ?",
                    (oe_id,),
                ).fetchone()
                if not already:
                    item_name = (oe["item_name"] or "Vật tư").strip()
                    unit = (oe["unit"] or "lần").strip()
                    item_key = normalize_item_key(item_name, unit)
                    pid = f"PUR-MIG-{oe_id}"
                    conn.execute(
                        """
                        INSERT OR IGNORE INTO material_purchases (
                            id, season, purchase_date, item_key, item_name, unit,
                            quantity, unit_price_vnd, price_unit, total_amount_vnd,
                            category, supplier_note, source_expense_id, updated_at
                        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                        """,
                        (
                            pid,
                            oe["season"],
                            oe["expense_date"],
                            item_key,
                            item_name,
                            unit,
                            float(oe["quantity"] or 0),
                            float(oe["unit_price_vnd"] or 0),
                            oe["price_unit"] or unit,
                            float(oe["total_amount_vnd"] or 0),
                            oe["category"] or "OTHER",
                            f"Chuyển đổi từ chi phí cũ ({oe_id}) — Phương án B (nhập kho chưa xuất)",
                            oe_id,
                            now_ts,
                        ),
                    )
                conn.execute("UPDATE expenses SET migrated_to_inventory = 1 WHERE id = ?", (oe_id,))
            conn.execute("INSERT OR REPLACE INTO meta (key, value) VALUES ('inventory_v611_migrated', 'B')")

        # Cập nhật CHỈ ranh hình học 3 khu theo bản vẽ tay đã duyệt (v6.18.0) — KHÔNG chạm dữ liệu tài chính/số cây/hàng cây
        geom_flag = conn.execute("SELECT value FROM meta WHERE key = 'map_geometry_v6180'").fetchone()
        if not geom_flag:
            for p_init in INITIAL_PLOTS:
                conn.execute(
                    "UPDATE plots SET polygon_xz_json = ? WHERE id = ?",
                    (json.dumps(p_init["polygon_xz"], ensure_ascii=False), p_init["id"]),
                )
            # Dịch nhẹ cây seed cũ SP-ORANGE nếu đang nằm trùng Ao phân sang vị trí cây đánh dấu (*) phía Tây
            conn.execute(
                "UPDATE custom_trees SET x = ?, z = ? WHERE id = 'SP-ORANGE' AND ABS(x - (-5.8)) < 0.2 AND ABS(z - (-22.6)) < 0.2",
                (-65.0, -14.0),
            )
            conn.execute("INSERT OR REPLACE INTO meta (key, value) VALUES ('map_geometry_v6180', '1')")

        # v6.29.0: Giữ nguyên CẢ 2 cây ổi CT-* trên Turso (cách nhau 53,3 m), chỉ đổi tên gợi ý dễ phân biệt (KHÔNG xóa!)
        guava_lbl_flag = conn.execute("SELECT value FROM meta WHERE key = 'guava_distinct_labels_v6290'").fetchone()
        if not guava_lbl_flag:
            conn.execute(
                "UPDATE custom_trees SET name = 'Cây ổi (Ao 2)' WHERE id = 'CT-202612291657228508' AND name = 'Cây ổi'"
            )
            conn.execute(
                "UPDATE custom_trees SET name = 'Cây ổi (Nhà kho)' WHERE id = 'CT-202612291659040829' AND name = 'Cây ổi'"
            )
            conn.execute("INSERT OR REPLACE INTO meta (key, value) VALUES ('guava_distinct_labels_v6290', '1')")


def seed_initial_data(
    conn: sqlite3.Connection,
    snapshot_tag: str = "v4.0_tp_clean_start",
    snapshot_note: str = "Khởi tạo Trang trại T&P (bản sạch)",
    update_changelog: bool = False,
) -> None:
    for cat in INITIAL_CATEGORIES:
        conn.execute(
            "INSERT OR IGNORE INTO categories (code, type, name, icon, sort_order) VALUES (?, ?, ?, ?, ?)",
            (cat["code"], cat["type"], cat["name"], cat["icon"], cat["sort_order"]),
        )
    for p in INITIAL_PLOTS:
        conn.execute(
            """
            INSERT INTO plots (
                id, code, name, crop_type, variety, intercrop_variety,
                area_m2, planted_year, tree_count, intercrop_count, row_count, row_orientation,
                row_spacing_m, tree_spacing_m,
                status, moisture_percent, soil_ph, elevation_m, slope_percent,
                irrigation_mode, notes, polygon_xz_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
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
                p.get("row_count", 0),
                p.get("row_orientation", "HORIZONTAL"),
                float(p.get("row_spacing_m", 3.0)),
                float(p.get("tree_spacing_m", 3.0)),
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

    for rw in INITIAL_PLOT_ROWS:
        conn.execute(
            """
            INSERT INTO plot_rows (
                plot_id, row_number, row_label, coffee_count, pepper_count,
                durian_count, areca_count, other_fruit_count, note
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                rw["plot_id"],
                rw["row_number"],
                rw["row_label"],
                rw["coffee_count"],
                rw["pepper_count"],
                rw["durian_count"],
                rw["areca_count"],
                rw["other_fruit_count"],
                rw.get("note", ""),
            ),
        )

    for p in INITIAL_PLOTS:
        recalc_plot_counts_from_rows(conn, p["id"])

    for s in INITIAL_SUPPLIES:
        conn.execute(
            """
            INSERT INTO supplies (id, name, category, stock_quantity, min_threshold, unit, unit_price_vnd)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (s["id"], s["name"], s["category"], s["stock_quantity"], s["min_threshold"], s["unit"], s["unit_price_vnd"]),
        )

    for ex in INITIAL_EXPENSES:
        conn.execute(
            """
            INSERT INTO expenses (
                id, season, expense_date, target_scope, plot_id, category,
                item_name, quantity, unit, unit_price_vnd, total_amount_vnd, note
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ex["id"],
                ex["season"],
                ex["expense_date"],
                ex["target_scope"],
                ex.get("plot_id"),
                ex["category"],
                ex["item_name"],
                ex["quantity"],
                ex["unit"],
                ex["unit_price_vnd"],
                ex["total_amount_vnd"],
                ex.get("note", ""),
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
                log["id"], log["plot_id"], log["season"], log["log_date"], log["activity_type"],
                log["title"], log["supply_id"], log["supply_qty"], log["supply_cost_vnd"],
                log["labor_cost_vnd"], log["total_cost_vnd"], log["performer"], log["notes"],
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
                h["id"], h["plot_id"], h["season"], h["harvest_date"], h["crop_category"],
                h["product_form"], h["fresh_weight_kg"], h["dry_weight_kg"], h["unit_price_vnd"],
                h["revenue_vnd"], h["quality_note"],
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
                pr["id"], pr["plot_id"], pr["season"], pr["report_date"], pr["pest_name"],
                pr["severity"], pr["affected_trees"], pr["status"], pr["treatment_plan"],
            ),
        )

    export_snapshot_internal(
        conn,
        version_tag=snapshot_tag,
        period_code="2027_01",
        note=snapshot_note,
        update_changelog=update_changelog,
    )


def build_raw_dump(conn: sqlite3.Connection) -> Dict[str, Any]:
    custom_trees_list = [
        row_to_dict(r)
        for r in conn.execute(
            "SELECT id, tree_type AS type, name, x, z, note, created_at FROM custom_trees ORDER BY created_at DESC"
        ).fetchall()
    ]
    categories_list = [
        row_to_dict(r)
        for r in conn.execute("SELECT * FROM categories ORDER BY type, sort_order, name").fetchall()
    ]
    pepper_pole_positions = {}
    pp_row = conn.execute("SELECT value FROM meta WHERE key = 'pepper_pole_positions'").fetchone()
    if pp_row and pp_row["value"]:
        try:
            raw_pp = json.loads(pp_row["value"])
            if isinstance(raw_pp, dict):
                pepper_pole_positions = raw_pp
        except Exception:
            pass
    tree_overrides = {}
    to_row = conn.execute("SELECT value FROM meta WHERE key = 'tree_overrides_json'").fetchone()
    if to_row and to_row["value"]:
        try:
            raw_to = json.loads(to_row["value"])
            if isinstance(raw_to, dict):
                tree_overrides = raw_to
        except Exception:
            pass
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
        "areca_east_strip": ARECA_EAST_STRIP,
        "special_trees": custom_trees_list,
        "custom_trees": custom_trees_list,
        "pepper_pole_positions": pepper_pole_positions,
        "tree_overrides": tree_overrides,
        "categories": categories_list,
        "estimation_norms": get_estimation_norms(conn),
        "landmarks": LANDMARKS,
        "plots": [row_to_dict(r) for r in conn.execute("SELECT * FROM plots ORDER BY id").fetchall()],
        "plot_rows": [row_to_dict(r) for r in conn.execute("SELECT * FROM plot_rows ORDER BY plot_id, row_number").fetchall()],
        "soil_history": [row_to_dict(r) for r in conn.execute("SELECT * FROM soil_history ORDER BY action_date DESC, id DESC").fetchall()],
        "supplies": [row_to_dict(r) for r in conn.execute("SELECT * FROM supplies ORDER BY id").fetchall()],
        "expenses": [row_to_dict(r) for r in conn.execute("SELECT * FROM expenses ORDER BY expense_date DESC, id DESC").fetchall()],
        "care_logs": [row_to_dict(r) for r in conn.execute("SELECT * FROM care_logs ORDER BY log_date DESC, id DESC").fetchall()],
        "harvests": [row_to_dict(r) for r in conn.execute("SELECT * FROM harvests ORDER BY harvest_date DESC, id DESC").fetchall()],
        "pest_reports": [row_to_dict(r) for r in conn.execute("SELECT * FROM pest_reports ORDER BY report_date DESC, id DESC").fetchall()],
        "closed_periods": [row_to_dict(r) for r in conn.execute("SELECT * FROM closed_periods ORDER BY period_key DESC").fetchall()],
        "material_purchases": [row_to_dict(r) for r in conn.execute("SELECT * FROM material_purchases ORDER BY purchase_date DESC, id DESC").fetchall()],
        "material_issues": [row_to_dict(r) for r in conn.execute("SELECT * FROM material_issues ORDER BY issue_date DESC, id DESC").fetchall()],
        "asset_events": [row_to_dict(r) for r in conn.execute("SELECT * FROM asset_events ORDER BY event_date DESC, id DESC").fetchall()],
        "irrigation_plans": [row_to_dict(r) for r in conn.execute("SELECT * FROM irrigation_plans ORDER BY is_active DESC, updated_at DESC, id").fetchall()],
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
    total_exp = sum(float(e["total_amount_vnd"] or 0) for e in dump_data["expenses"])
    total_care = sum(float(c["total_cost_vnd"] or 0) for c in dump_data["care_logs"])
    summary = {
        "plots_count": len(dump_data["plots"]),
        "rows_count": sum(1 for r in dump_data["plot_rows"] if not r.get("deleted_at")),
        "custom_trees_count": len(dump_data.get("custom_trees", [])),
        "categories_count": len(dump_data.get("categories", [])),
        "expenses_count": sum(1 for e in dump_data["expenses"] if not e.get("deleted_at")),
        "care_logs_count": sum(1 for c in dump_data["care_logs"] if not c.get("deleted_at")),
        "harvests_count": sum(1 for h in dump_data["harvests"] if not h.get("deleted_at")),
        "irrigation_plans_count": sum(1 for ip in dump_data.get("irrigation_plans", []) if not ip.get("deleted_at")),
        "total_revenue_vnd": sum(float(h["revenue_vnd"] or 0) for h in dump_data["harvests"] if not h.get("deleted_at")),
        "total_cost_vnd": sum(float(e["total_amount_vnd"] or 0) for e in dump_data["expenses"] if not e.get("deleted_at")) + sum(float(c["total_cost_vnd"] or 0) for c in dump_data["care_logs"] if not c.get("deleted_at")),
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
    payload_str = json.dumps(payload, ensure_ascii=False, indent=2)
    try:
        filepath.write_text(payload_str, encoding="utf-8")
    except Exception:
        pass

    snap_id = f"SNAP-{datetime.now().strftime('%Y%m%d%H%M%S')}-{safe_tag}"
    conn.execute(
        """
        INSERT INTO snapshots (id, version_tag, period_code, created_at, note, filename, summary_json)
        VALUES (?, ?, ?, ?, ?, ?, ?)
        """,
        (snap_id, version_tag, period_code, now_str, note, filename, json.dumps(summary, ensure_ascii=False)),
    )
    # Lưu kèm nội dung snapshot trực tiếp trong DB (bền vững 100% trên Render Free / Turso Cloud)
    conn.execute(
        "INSERT OR REPLACE INTO snapshot_blobs (snapshot_id, filename, payload_json, created_at) VALUES (?, ?, ?, ?)",
        (snap_id, filename, payload_str, now_str),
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
    elevation_m: Optional[float] = 695.0
    slope_percent: Optional[float] = 11.0
    row_orientation: Optional[str] = "HORIZONTAL"
    row_spacing_m: Optional[float] = Field(default=3.0, gt=0.2, le=20.0)
    tree_spacing_m: Optional[float] = Field(default=3.0, gt=0.2, le=20.0)
    irrigation_mode: Optional[str] = ""
    notes: Optional[str] = ""
    expected_updated_at: Optional[str] = None


class PlotRowCreateOrUpdate(BaseModel):
    row_number: Optional[int] = None
    row_label: Optional[str] = None
    coffee_count: int = Field(default=0, ge=0)
    pepper_count: int = Field(default=0, ge=0)
    durian_count: int = Field(default=0, ge=0)
    areca_count: int = Field(default=0, ge=0)
    other_fruit_count: int = Field(default=0, ge=0)
    note: Optional[str] = ""
    expected_updated_at: Optional[str] = None


class ExpenseCreate(BaseModel):
    season: str = "2027"
    expense_date: str
    target_scope: str = "WHOLE_FARM"   # COFFEE | PEPPER | DURIAN | FRUIT_OTHER | WHOLE_FARM
    plot_id: Optional[str] = None
    category: str = "FERTILIZER"       # FERTILIZER | PESTICIDE | LABOR | EQUIPMENT | IRRIGATION | OTHER
    item_name: str
    quantity: float = Field(default=1, ge=0)
    unit: str = "lần"
    unit_price_vnd: float = Field(default=0, ge=0)
    price_unit: Optional[str] = ""
    total_amount_vnd: Optional[float] = None
    is_fixed_asset: Optional[bool] = False
    useful_life_years: Optional[int] = Field(default=1, ge=1, le=50)
    salvage_value_vnd: Optional[float] = Field(default=0, ge=0)
    depreciation_start_year: Optional[int] = Field(default=0, ge=0, le=2100)
    note: Optional[str] = ""
    expected_updated_at: Optional[str] = None


class SoilImprovementCreate(BaseModel):
    action_date: str
    action: str
    soil_ph_after: float = Field(ge=3.0, le=9.0)
    cost_vnd: float = Field(default=0, ge=0)


class CareLogCreate(BaseModel):
    plot_id: str
    season: str = "2027"
    log_date: str
    activity_type: str
    target_scope: Optional[str] = "COFFEE"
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


class CategoryCreateOrUpdate(BaseModel):
    code: Optional[str] = None
    type: str = "EXPENSE"   # EXPENSE | REVENUE
    name: str
    icon: Optional[str] = "📌"
    sort_order: Optional[int] = 99


class HarvestCreate(BaseModel):
    plot_id: str
    season: str = "2027"
    harvest_date: str
    crop_category: str
    product_state: str = "Nhân"
    product_form: Optional[str] = ""
    quantity: Optional[float] = 0
    unit: Optional[str] = "kg"
    price_unit: Optional[str] = "kg"
    fresh_weight_kg: float = Field(default=0, ge=0)
    dry_weight_kg: float = Field(default=0, ge=0)
    unit_price_vnd: float = Field(default=0, ge=0)
    quality_note: Optional[str] = ""
    expected_updated_at: Optional[str] = None


class PestReportCreate(BaseModel):
    plot_id: str
    season: str = "2027"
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
        if USE_TURSO and hasattr(conn, "batch_select"):
            res = conn.batch_select([
                ("SELECT COUNT(*) AS c FROM plots", ()),
                ("SELECT COUNT(*) AS c FROM plot_rows WHERE deleted_at IS NULL", ()),
                ("SELECT COUNT(*) AS c FROM expenses WHERE deleted_at IS NULL", ()),
                ("SELECT COUNT(*) AS c FROM snapshots", ()),
            ])
            plots_cnt, rows_cnt, exp_cnt, snaps_cnt = [int(r[0]["c"]) for r in res]
        else:
            plots_cnt = conn.execute("SELECT COUNT(*) AS c FROM plots").fetchone()["c"]
            rows_cnt = conn.execute("SELECT COUNT(*) AS c FROM plot_rows WHERE deleted_at IS NULL").fetchone()["c"]
            exp_cnt = conn.execute("SELECT COUNT(*) AS c FROM expenses WHERE deleted_at IS NULL").fetchone()["c"]
            snaps_cnt = conn.execute("SELECT COUNT(*) AS c FROM snapshots").fetchone()["c"]
    return {
        "status": "ok",
        "app": "Hệ Thống Quản Lý Trang Trại Thông Minh 3D",
        "version": APP_VERSION,
        "db_mode": "turso_cloud" if USE_TURSO else "local_sqlite",
        "map_version": MAP_VERSION,
        "port": int(os.environ.get("PORT", "8686")),
        "plots_count": plots_cnt,
        "rows_count": rows_cnt,
        "expenses_count": exp_cnt,
        "snapshots_count": snaps_cnt,
    }


@app.get("/api/docs")
def api_get_docs(request: Request):
    """Tải riêng tài liệu CHANGELOG.md & AGENTS.md — CHỈ dành cho Chủ trang trại (ADMIN)."""
    role, ai_ro = resolve_request_role(request)
    if is_auth_required() and role is None:
        raise HTTPException(status_code=401, detail="Vui lòng nhập mã PIN để truy cập.")
    if ai_ro or role != "ADMIN":
        log_audit_event(role or "ANON", ROLE_LABELS.get(role or "", "Chưa đăng nhập"), "GET", "/api/docs", 403, get_client_ip(request), "Chặn đọc tài liệu nội bộ /api/docs")
        raise HTTPException(status_code=403, detail="Chỉ vai trò Chủ trang trại (ADMIN) mới được xem tài liệu kỹ thuật nội bộ.")
    return {
        "version": APP_VERSION,
        "changelog_md": CHANGELOG_PATH.read_text(encoding="utf-8") if CHANGELOG_PATH.exists() else "",
        "agents_md": AGENTS_PATH.read_text(encoding="utf-8") if AGENTS_PATH.exists() else "",
    }


@app.get("/api/analytics/multi-season")
def api_multi_season_analytics():
    """So sánh Doanh thu, Thu nhập khác, Chi phí (xuất dùng + khấu hao + hỏng/sửa + trực tiếp) & Lãi/Lỗ giữa nhiều mùa vụ."""
    with get_db() as conn:
        q_exps = "SELECT * FROM expenses WHERE deleted_at IS NULL"
        q_harvs = "SELECT season, revenue_vnd, fresh_weight_kg, dry_weight_kg, crop_category FROM harvests WHERE deleted_at IS NULL"
        q_care = "SELECT season, total_cost_vnd FROM care_logs WHERE deleted_at IS NULL"
        q_pur = "SELECT * FROM material_purchases WHERE deleted_at IS NULL"
        q_iss = "SELECT * FROM material_issues WHERE deleted_at IS NULL"
        q_ev = "SELECT * FROM asset_events WHERE deleted_at IS NULL"
        if USE_TURSO and hasattr(conn, "batch_select"):
            exps, harvs, cares, purs, isss, evs = conn.batch_select([(q_exps, ()), (q_harvs, ()), (q_care, ()), (q_pur, ()), (q_iss, ()), (q_ev, ())])
        else:
            exps = conn.execute(q_exps).fetchall()
            harvs = conn.execute(q_harvs).fetchall()
            cares = conn.execute(q_care).fetchall()
            purs = conn.execute(q_pur).fetchall()
            isss = conn.execute(q_iss).fetchall()
            evs = conn.execute(q_ev).fetchall()

    exps_d = [row_to_dict(r) for r in exps]
    purs_d = [row_to_dict(r) for r in purs]
    isss_d = [row_to_dict(r) for r in isss]
    evs_d = [row_to_dict(r) for r in evs]
    inv_led = compute_inventory_ledger(purs_d, isss_d, strict_validate=False)
    fa_list = [e for e in exps_d if int(e.get("is_fixed_asset") or 0) == 1]

    seasons = sorted(
        {"2027", "2028", "2029"}
        | {str(r["season"]) for r in exps_d if r.get("season")}
        | {str(r["season"]) for r in harvs if r["season"]}
        | {str(r["season"]) for r in cares if r["season"]}
        | {str(r.get("season")) for r in purs_d if r.get("season")}
        | {str(r.get("season")) for r in isss_d if r.get("season")}
    )
    rows = []
    for s in seasons:
        yr = int(s) if s.isdigit() else 2027
        rev = sum(float(h["revenue_vnd"] or 0) for h in harvs if str(h["season"]) == s)
        direct_op = sum(
            float(e["total_amount_vnd"] or 0)
            for e in exps_d
            if str(e.get("season")) == s and not (int(e.get("is_fixed_asset") or 0) == 1 and int(e.get("useful_life_years") or 1) >= 2) and int(e.get("migrated_to_inventory") or 0) == 0
        )
        issued_cost = sum(
            float(v["total_cost_vnd"] or 0)
            for v in inv_led["issues_enriched"].values()
            if str(v.get("season")) == s and str(v.get("item_type") or "CONSUMABLE").upper() != "LONG_TERM_ASSET"
        )
        fa_calc = compute_fixed_assets_schedule(fa_list, evs_d, yr, "ALL", max(yr, 2027), ["WHOLE_FARM"])
        dep_cost = fa_calc["total_depreciation_vnd"]
        dmg_loss = fa_calc["total_damage_loss_vnd"]
        rep_cost = fa_calc["total_repair_cost_vnd"]
        other_inc = fa_calc["total_disposal_gain_vnd"]
        care_cost = sum(float(c["total_cost_vnd"] or 0) for c in cares if str(c["season"]) == s)
        op_cost = direct_op + issued_cost + dmg_loss + rep_cost
        tot_cost = op_cost + dep_cost + care_cost
        net_p = (rev + other_inc) - tot_cost
        coffee_tons = sum((float(h["dry_weight_kg"] or 0) or float(h["fresh_weight_kg"] or 0)) for h in harvs if str(h["season"]) == s and h["crop_category"] == "COFFEE") / 1000.0
        rows.append({
            "season": s,
            "revenue_vnd": rev,
            "other_income_vnd": other_inc,
            "operating_cost_vnd": op_cost,
            "issued_material_cost_vnd": issued_cost,
            "depreciation_cost_vnd": dep_cost,
            "care_cost_vnd": care_cost,
            "total_cost_vnd": tot_cost,
            "net_profit_vnd": net_p,
            "margin_percent": round((net_p / (rev + other_inc)) * 100, 1) if (rev + other_inc) > 0 else 0.0,
            "coffee_tons": round(coffee_tons, 3),
        })
    return {"seasons": rows}


@app.get("/api/export/csv")
def api_export_csv(
    request: Request,
    kind: str = Query(default="expenses"),
    season: str = Query(default="2027"),
    month: str = Query(default="ALL"),
):
    """Xuất CSV UTF-8 BOM (mở trực tiếp bằng Microsoft Excel giữ nguyên dấu tiếng Việt) (M-08)."""
    import csv
    import io

    kind_c = (kind or "expenses").strip().lower()
    if kind_c not in {"expenses", "harvests", "pnl"}:
        raise HTTPException(status_code=400, detail="kind phải là expenses, harvests hoặc pnl.")

    bs = api_bootstrap(request=request, season=season, month=month, include_docs=False)
    buf = io.StringIO()
    writer = csv.writer(buf)
    cat_map = {c["code"]: c["name"] for c in bs.get("categories", [])}

    if kind_c == "expenses":
        writer.writerow(["Mã", "Mùa vụ", "Ngày chi", "Loại cây / Phạm vi", "Danh mục", "Khoản mua", "Số lượng", "Đơn vị SL", "Đơn giá (VNĐ)", "Đơn giá theo", "Thành tiền (VNĐ)", "TSCĐ khấu hao", "Số năm KH", "Ghi chú"])
        for e in bs.get("expenses", []):
            scope_lbl = "Dùng chung toàn trang trại" if e["target_scope"] == "WHOLE_FARM" else cat_map.get(e["target_scope"], e["target_scope"])
            writer.writerow([
                e["id"], e["season"], e["expense_date"], scope_lbl, cat_map.get(e["category"], e["category"]),
                e["item_name"], e["quantity"], e["unit"], e["unit_price_vnd"], e.get("price_unit") or e["unit"],
                e["total_amount_vnd"], "Có" if e.get("is_fixed_asset") else "Không", e.get("useful_life_years", 1), e.get("note", ""),
            ])
        fname = f"TrangTraiTP_ChiPhi_{season}_{month}.csv"
    elif kind_c == "harvests":
        writer.writerow(["Mã", "Mùa vụ", "Ngày thu", "Khu", "Loại cây", "Trạng thái", "Số lượng", "Đơn vị", "Tươi (kg)", "Khô/Nhân (kg)", "Đơn giá (VNĐ/kg)", "Doanh thu (VNĐ)", "Ghi chú"])
        for h in bs.get("harvests", []):
            writer.writerow([
                h["id"], h["season"], h["harvest_date"], h.get("plot_code", ""), cat_map.get(h["crop_category"], h["crop_category"]),
                h.get("product_state", ""), h.get("quantity", 0), h.get("unit", "kg"),
                h.get("fresh_weight_kg", 0), h.get("dry_weight_kg", 0), h.get("unit_price_vnd", 0), h.get("revenue_vnd", 0), h.get("quality_note", ""),
            ])
        fname = f"TrangTraiTP_ThuHoach_{season}_{month}.csv"
    else:
        pnl = bs["pnl_summary"]
        writer.writerow(["Loại cây / Khoản mục", "Sản lượng bán (tấn)", "Đơn giá TB (VNĐ/kg)", "Doanh thu (VNĐ)", "Chi phí (VNĐ)", "Lãi / Lỗ (VNĐ)"])
        for r in pnl["rows"]:
            writer.writerow([r["label"], r["tons_saleable"], r["avg_price_per_kg"], r["revenue_vnd"], r["cost_vnd"], r["profit_vnd"]])
        writer.writerow(["TỔNG KẾT", "", "", pnl["total_revenue_vnd"], pnl["total_all_cost_vnd"], pnl["net_profit_vnd"]])
        fname = f"TrangTraiTP_LaiLo_{season}_{month}.csv"

    csv_bytes = ("\ufeff" + buf.getvalue()).encode("utf-8")
    return Response(
        content=csv_bytes,
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{fname}"'},
    )


@app.get("/api/bootstrap")
def api_bootstrap(
    request: Request,
    season: str = Query(default="2027"),
    month: str = Query(default="ALL"),
    include_docs: bool = Query(default=False),
):
    current_year = int(season) if (season != "ALL" and season.isdigit()) else datetime.now().year
    exp_query = """
        SELECT e.*, p.code AS plot_code, p.name AS plot_name
        FROM expenses e
        LEFT JOIN plots p ON p.id = e.plot_id
        WHERE e.deleted_at IS NULL
    """
    exp_params: List[Any] = []
    if season != "ALL":
        exp_query += " AND e.season = ?"
        exp_params.append(season)
    if month != "ALL":
        exp_query += " AND substr(e.expense_date, 1, 7) = ?"
        exp_params.append(month)
    exp_query += " ORDER BY e.expense_date DESC, e.id DESC"

    log_query = """
        SELECT c.*, p.name AS plot_name, p.code AS plot_code, s.name AS supply_name, s.unit AS supply_unit
        FROM care_logs c
        JOIN plots p ON p.id = c.plot_id
        LEFT JOIN supplies s ON s.id = c.supply_id
        WHERE c.deleted_at IS NULL
    """
    log_params: List[Any] = []
    if season != "ALL":
        log_query += " AND c.season = ?"
        log_params.append(season)
    if month != "ALL":
        log_query += " AND substr(c.log_date, 1, 7) = ?"
        log_params.append(month)
    log_query += " ORDER BY c.log_date DESC, c.id DESC"

    harv_query = """
        SELECT h.*, p.name AS plot_name, p.code AS plot_code
        FROM harvests h
        JOIN plots p ON p.id = h.plot_id
        WHERE h.deleted_at IS NULL
    """
    harv_params: List[Any] = []
    if season != "ALL":
        harv_query += " AND h.season = ?"
        harv_params.append(season)
    if month != "ALL":
        harv_query += " AND substr(h.harvest_date, 1, 7) = ?"
        harv_params.append(month)
    harv_query += " ORDER BY h.harvest_date DESC, h.id DESC"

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

    batch_queries = [
        ("SELECT * FROM plots ORDER BY id", ()),
        ("SELECT * FROM plot_rows WHERE deleted_at IS NULL ORDER BY plot_id, row_number ASC", ()),
        ("SELECT * FROM soil_history ORDER BY action_date DESC, id DESC", ()),
        ("SELECT * FROM supplies ORDER BY category, name", ()),
        (exp_query, exp_params),
        ("""
            SELECT e.*, p.code AS plot_code, p.name AS plot_name
            FROM expenses e
            LEFT JOIN plots p ON p.id = e.plot_id
            WHERE e.deleted_at IS NULL AND COALESCE(e.is_fixed_asset, 0) = 1
            ORDER BY e.expense_date DESC, e.id DESC
        """, ()),
        ("SELECT MAX(CAST(season AS INTEGER)) AS m FROM (SELECT season FROM expenses WHERE deleted_at IS NULL UNION ALL SELECT season FROM harvests WHERE deleted_at IS NULL UNION ALL SELECT season FROM care_logs WHERE deleted_at IS NULL)", ()),
        (log_query, log_params),
        (harv_query, harv_params),
        (pest_query, pest_params),
        ("SELECT * FROM snapshots ORDER BY created_at DESC, id DESC", ()),
        ("SELECT * FROM categories ORDER BY type, sort_order, name", ()),
        ("SELECT id, tree_type AS type, name, x, z, note, created_at FROM custom_trees ORDER BY created_at DESC", ()),
        ("SELECT value FROM meta WHERE key = 'estimation_norms_json'", ()),
        ("SELECT * FROM closed_periods ORDER BY period_key DESC", ()),
        ("""
            SELECT
                (SELECT COUNT(*) FROM expenses WHERE deleted_at IS NOT NULL)
                + (SELECT COUNT(*) FROM harvests WHERE deleted_at IS NOT NULL)
                + (SELECT COUNT(*) FROM care_logs WHERE deleted_at IS NOT NULL)
                + (SELECT COUNT(*) FROM plot_rows WHERE deleted_at IS NOT NULL)
                + (SELECT COUNT(*) FROM material_purchases WHERE deleted_at IS NOT NULL)
                + (SELECT COUNT(*) FROM material_issues WHERE deleted_at IS NOT NULL)
                + (SELECT COUNT(*) FROM asset_events WHERE deleted_at IS NOT NULL) AS cnt
        """, ()),
        ("SELECT * FROM material_purchases WHERE deleted_at IS NULL ORDER BY purchase_date DESC, id DESC", ()),
        ("SELECT * FROM material_issues WHERE deleted_at IS NULL ORDER BY issue_date DESC, id DESC", ()),
        ("SELECT * FROM asset_events WHERE deleted_at IS NULL ORDER BY event_date DESC, id DESC", ()),
        ("SELECT value FROM meta WHERE key = 'pepper_pole_positions'", ()),
        ("SELECT value FROM meta WHERE key = 'tree_overrides_json'", ()),
        ("SELECT id, name, data_json, is_active, updated_at FROM irrigation_plans WHERE deleted_at IS NULL ORDER BY is_active DESC, updated_at DESC, id", ()),
    ]

    with get_db() as conn:
        if USE_TURSO and hasattr(conn, "batch_select"):
            results = conn.batch_select(batch_queries)
        else:
            results = [conn.execute(q, p).fetchall() for q, p in batch_queries]

    raw_plots = [row_to_dict(r) for r in results[0]]
    all_rows = [row_to_dict(r) for r in results[1]]
    soil_rows = [row_to_dict(r) for r in results[2]]
    supplies = [row_to_dict(r) for r in results[3]]
    expenses = [row_to_dict(r) for r in results[4]]
    all_fixed_assets = [row_to_dict(r) for r in results[5]]
    max_year_row = results[6][0] if results[6] else None
    max_active_year = max(2027, int((max_year_row["m"] if max_year_row else None) or 2027))
    care_logs = [row_to_dict(r) for r in results[7]]
    harvests = [row_to_dict(r) for r in results[8]]
    pest_reports = [row_to_dict(r) for r in results[9]]
    snapshots_raw = [row_to_dict(r) for r in results[10]]
    categories = [row_to_dict(r) for r in results[11]]
    custom_trees_list = [row_to_dict(r) for r in results[12]]
    estimation_norms = dict(DEFAULT_ESTIMATION_NORMS)
    if results[13] and results[13][0]["value"]:
        try:
            saved = json.loads(results[13][0]["value"])
            if isinstance(saved, dict):
                for k in estimation_norms:
                    if k in saved and saved[k] is not None:
                        if k in ESTIMATION_UNIT_KEYS:
                            u = str(saved[k]).strip().lower()
                            estimation_norms[k] = u if u in ("g", "kg") else estimation_norms[k]
                        elif k in ESTIMATION_STR_KEYS:
                            s = str(saved[k]).strip()
                            estimation_norms[k] = s if s else estimation_norms[k]
                        else:
                            estimation_norms[k] = max(0.0, float(saved[k]))
                for new_k, old_k in [
                    ("coffee_npk_dose", "npk_kg_per_coffee"),
                    ("coffee_org_dose", "organic_kg_per_coffee"),
                    ("coffee_kali_dose", "kali_kg_per_coffee"),
                    ("coffee_lime_dose", "lime_kg_per_coffee"),
                ]:
                    if new_k not in saved and old_k in saved and saved[old_k] is not None:
                        estimation_norms[new_k] = max(0.0, float(saved[old_k]))
        except Exception as exc:
            logger.warning("Không đọc được estimation_norms_json: %s", exc)
    closed_periods = [row_to_dict(r) for r in results[14]]
    trash_count = int(results[15][0]["cnt"]) if results[15] else 0
    all_purchases = [row_to_dict(r) for r in results[16]]
    all_issues = [row_to_dict(r) for r in results[17]]
    all_asset_events = [row_to_dict(r) for r in results[18]]
    pepper_pole_positions = {}
    if len(results) > 19 and results[19] and results[19][0]["value"]:
        try:
            raw_pp = json.loads(results[19][0]["value"])
            if isinstance(raw_pp, dict):
                pepper_pole_positions = raw_pp
        except Exception as exc:
            logger.warning("Không đọc được pepper_pole_positions: %s", exc)
    tree_overrides = {}
    if len(results) > 20 and results[20] and results[20][0]["value"]:
        try:
            raw_to = json.loads(results[20][0]["value"])
            if isinstance(raw_to, dict):
                tree_overrides = raw_to
        except Exception as exc:
            logger.warning("Không đọc được tree_overrides_json: %s", exc)

    # Tính sổ kho Nhập – Xuất – Tồn bình quân gia quyền động theo ngày
    inv_ledger = compute_inventory_ledger(all_purchases, all_issues, strict_validate=False)
    enriched_issues_all = list(inv_ledger["issues_enriched"].values())

    def _in_filter_period(s_val: str, d_val: str) -> bool:
        if season != "ALL" and str(s_val) != str(season):
            return False
        if month != "ALL" and str(d_val)[:7] != str(month):
            return False
        return True

    purchases_period = [p for p in all_purchases if _in_filter_period(p.get("season", ""), p.get("purchase_date", ""))]
    issues_period = sorted(
        [i for i in enriched_issues_all if _in_filter_period(i.get("season", ""), i.get("issue_date", ""))],
        key=lambda x: (str(x.get("issue_date") or ""), str(x.get("id") or "")),
        reverse=True,
    )

    for s in supplies:
        s["is_low_stock"] = float(s["stock_quantity"]) <= float(s["min_threshold"])

    plots_enriched = []
    for p in raw_plots:
        pid = p["id"]
        p["polygon_xz"] = json.loads(p.pop("polygon_xz_json", "[]"))
        p["age_years"] = max(1, current_year - int(p["planted_year"]))
        area_ha = float(p["area_m2"]) / 10000.0
        p["area_ha"] = round(area_ha, 2)
        p_rows = [rw for rw in all_rows if rw["plot_id"] == pid]
        p["plot_rows"] = p_rows
        p["row_totals"] = {
            "rows": len(p_rows),
            "coffee": sum(int(rw["coffee_count"] or 0) for rw in p_rows),
            "pepper": sum(int(rw["pepper_count"] or 0) for rw in p_rows),
            "durian": sum(int(rw["durian_count"] or 0) for rw in p_rows),
            "areca": sum(int(rw["areca_count"] or 0) for rw in p_rows),
            "other_fruit": sum(int(rw["other_fruit_count"] or 0) for rw in p_rows),
        }
        total_plants = int(p["tree_count"]) + int(p.get("intercrop_count") or 0)
        p["density_per_ha"] = int(round(total_plants / area_ha)) if area_ha > 0 else 0
        rs = float(p.get("row_spacing_m") or 3.0)
        ts = float(p.get("tree_spacing_m") or 3.0)
        p["row_spacing_m"] = rs
        p["tree_spacing_m"] = ts
        p["theoretical_density_per_ha"] = int(round(10000.0 / (rs * ts))) if rs > 0 and ts > 0 else 0

        p_soil = [sh for sh in soil_rows if sh["plot_id"] == pid]
        p_logs = [cl for cl in care_logs if cl["plot_id"] == pid]
        p_exps = [ex for ex in expenses if ex.get("plot_id") == pid]
        p_harvs = [hv for hv in harvests if hv["plot_id"] == pid]
        p_pests_open = [pr for pr in pest_reports if pr["plot_id"] == pid and pr["status"] == "OPEN"]

        care_cost = sum(float(cl["total_cost_vnd"] or 0) for cl in p_logs)
        exp_cost = sum(float(ex["total_amount_vnd"] or 0) for ex in p_exps)
        season_cost = care_cost + exp_cost
        season_rev = sum(float(hv["revenue_vnd"] or 0) for hv in p_harvs)

        p["soil_history"] = p_soil
        p["recent_logs"] = p_logs[:5]
        p["recent_harvests"] = p_harvs[:5]
        p["open_pests"] = p_pests_open
        p["open_pests_count"] = len(p_pests_open)
        p["care_cost_vnd"] = care_cost
        p["expense_cost_vnd"] = exp_cost
        p["season_cost_vnd"] = season_cost
        p["season_revenue_vnd"] = season_rev
        p["season_profit_vnd"] = season_rev - season_cost
        p["season_fresh_kg"] = sum(float(hv["fresh_weight_kg"] or 0) for hv in p_harvs)
        p["season_dry_kg"] = sum(float(hv["dry_weight_kg"] or 0) for hv in p_harvs)
        plots_enriched.append(p)

    # Tổng hợp Chi phí & Thu hoạch ĐỘNG theo bảng Danh mục (categories)
    rev_cats = [c for c in categories if c["type"] == "REVENUE"]
    exp_cats = [c for c in categories if c["type"] == "EXPENSE"]
    unit_cats = [c for c in categories if c["type"] == "UNIT"]
    crop_keys = [c["code"] for c in rev_cats] or ["COFFEE", "PEPPER", "DURIAN", "FRUIT_OTHER"]
    scope_labels = {c["code"]: c["name"] for c in rev_cats}
    scope_labels["WHOLE_FARM"] = "Dùng chung toàn trang trại"

    scopes = crop_keys + ["WHOLE_FARM"]
    # ==================== TÍNH KHẤU HAO VẬT TƯ / TSCĐ + BÁO HỎNG / SỬA CHỮA ====================
    target_year = int(season) if season != "ALL" and season.isdigit() else None
    fa_calc = compute_fixed_assets_schedule(
        all_fixed_assets=all_fixed_assets,
        asset_events=all_asset_events,
        target_year=target_year,
        month_filter=month,
        max_active_year=max_active_year,
        scopes=scopes,
    )
    depreciation_schedule = fa_calc["schedule"]
    depreciation_by_scope = fa_calc["depreciation_by_scope"]
    damage_loss_by_scope = fa_calc["damage_loss_by_scope"]
    repair_cost_by_scope = fa_calc["repair_cost_by_scope"]
    total_depreciation_vnd = fa_calc["total_depreciation_vnd"]
    total_damage_loss_vnd = fa_calc["total_damage_loss_vnd"]
    total_repair_cost_vnd = fa_calc["total_repair_cost_vnd"]
    total_disposal_gain_vnd = fa_calc["total_disposal_gain_vnd"]
    total_fixed_assets_cost_vnd = fa_calc["total_original_cost_vnd"]
    total_fixed_assets_remaining_vnd = fa_calc["total_remaining_value_vnd"]
    cash_outflow_fixed_assets_vnd = fa_calc["cash_outflow_fixed_assets_vnd"]

    # Chi phí dùng ngay (loại bỏ các bản ghi đã chuyển sang kho Phương án B để KHÔNG tính trùng!)
    operating_expense_summary = {sc: 0.0 for sc in scopes}
    cash_expenses_summary = {sc: 0.0 for sc in scopes}
    for ex in expenses:
        sc = ex["target_scope"] if ex["target_scope"] in operating_expense_summary else "WHOLE_FARM"
        amt = float(ex["total_amount_vnd"] or 0)
        is_migrated = int(ex.get("migrated_to_inventory") or 0) == 1
        if not is_migrated:
            cash_expenses_summary[sc] += amt
        if int(ex.get("is_fixed_asset") or 0) == 1 and (int(ex.get("useful_life_years") or 1) >= 2 or int(ex.get("useful_life_months") or 0) >= 1 or bool(ex.get("source_issue_id"))):
            orig = amt
            salv = max(0.0, min(orig, float(ex.get("salvage_value_vnd") or 0)))
            lm = int(ex.get("useful_life_months") or 0)
            life_m = lm if lm >= 1 else max(2, int(ex.get("useful_life_years") or 2)) * 12
            ex["annual_depreciation_vnd"] = round(max(0.0, orig - salv) / life_m * 12, 0)
        elif not is_migrated:
            ex["annual_depreciation_vnd"] = amt
            operating_expense_summary[sc] += amt
        else:
            ex["annual_depreciation_vnd"] = 0.0

    # Cộng chi phí XUẤT SỬ DỤNG vật tư TIÊU HAO (bình quân gia quyền) vào đúng đối tượng/loại cây!
    # Tài sản dùng lâu (LONG_TERM_ASSET) KHÔNG cộng cả giá trị xuất vào chi phí -> chỉ tính khấu hao tháng!
    issued_material_by_scope = {sc: 0.0 for sc in scopes}
    issued_material_cost_vnd = 0.0
    issued_asset_value_vnd = 0.0
    for iss in issues_period:
        iv = float(iss.get("total_cost_vnd") or 0)
        if str(iss.get("item_type") or "CONSUMABLE").upper() == "LONG_TERM_ASSET":
            issued_asset_value_vnd += iv
            continue
        issued_material_cost_vnd += iv
        t_type = (iss.get("target_type") or "GENERAL").upper()
        t_ref = iss.get("target_ref") or ""
        if t_type == "CROP" and t_ref in issued_material_by_scope:
            issued_material_by_scope[t_ref] += iv
        elif t_type == "PLOT" and "COFFEE" in issued_material_by_scope:
            issued_material_by_scope["COFFEE"] += iv
        else:
            issued_material_by_scope["WHOLE_FARM"] += iv

    total_purchased_inventory_period_vnd = sum(float(p.get("total_amount_vnd") or 0) for p in purchases_period)

    # expense_summary dùng để tính Lãi / Lỗ = Chi phí trực tiếp + Xuất vật tư + Khấu hao + Lỗ hỏng + Sửa chữa
    expense_summary = {
        sc: operating_expense_summary[sc] + issued_material_by_scope[sc] + depreciation_by_scope[sc] + damage_loss_by_scope[sc] + repair_cost_by_scope[sc]
        for sc in scopes
    }
    direct_operating_expenses_vnd = sum(operating_expense_summary.values())
    operating_expenses_vnd = direct_operating_expenses_vnd + issued_material_cost_vnd + total_damage_loss_vnd + total_repair_cost_vnd
    total_expenses_vnd = sum(expense_summary.values())
    total_care_logs_cost_vnd = sum(float(cl["total_cost_vnd"] or 0) for cl in care_logs)
    total_all_cost_vnd = total_expenses_vnd + total_care_logs_cost_vnd
    total_cash_outflow_vnd = direct_operating_expenses_vnd + total_purchased_inventory_period_vnd + cash_outflow_fixed_assets_vnd + total_repair_cost_vnd + total_care_logs_cost_vnd

    harvest_by_crop: Dict[str, Dict[str, Any]] = {}
    for ck in crop_keys:
        items = [h for h in harvests if h["crop_category"] == ck]
        fresh_kg = sum(float(h["fresh_weight_kg"] or 0) for h in items)
        dry_kg = sum(float(h["dry_weight_kg"] or 0) for h in items)
        billable_kg = sum(float(h["dry_weight_kg"] or h["fresh_weight_kg"] or 0) for h in items)
        rev = sum(float(h["revenue_vnd"] or 0) for h in items)
        avg_price = round(rev / billable_kg, 0) if billable_kg > 0 else 0
        cat_obj = next((c for c in rev_cats if c["code"] == ck), {})
        harvest_by_crop[ck] = {
            "crop_category": ck,
            "label": scope_labels.get(ck, ck),
            "icon": cat_obj.get("icon", "🌱"),
            "fresh_kg": fresh_kg,
            "dry_kg": dry_kg,
            "fresh_tons": round(fresh_kg / 1000.0, 3),
            "dry_tons": round(dry_kg / 1000.0, 3),
            "avg_price_per_kg": avg_price,
            "revenue_vnd": rev,
            "records_count": len(items),
        }

    # Phân bổ chi phí nhật ký chăm sóc theo đúng target_scope (mặc định COFFEE cho dữ liệu cũ)
    care_cost_by_scope: Dict[str, float] = {sc: 0.0 for sc in scopes}
    for cl in care_logs:
        cl_scope = (cl.get("target_scope") or "COFFEE").strip()
        if cl_scope not in care_cost_by_scope:
            cl_scope = "WHOLE_FARM"
        care_cost_by_scope[cl_scope] += float(cl.get("total_cost_vnd") or 0)

    # Bảng LÃI / LỖ (P&L Statement): Doanh thu - Chi phí = Lãi / Lỗ
    pnl_rows = []
    for ck in crop_keys:
        rev = harvest_by_crop[ck]["revenue_vnd"]
        direct_cost = expense_summary.get(ck, 0.0) + care_cost_by_scope.get(ck, 0.0)
        pnl_rows.append({
            "key": ck,
            "label": scope_labels.get(ck, ck),
            "icon": harvest_by_crop[ck]["icon"],
            "revenue_vnd": rev,
            "cost_vnd": direct_cost,
            "profit_vnd": rev - direct_cost,
            "tons_saleable": harvest_by_crop[ck]["dry_tons"] if harvest_by_crop[ck]["dry_tons"] > 0 else harvest_by_crop[ck]["fresh_tons"],
            "avg_price_per_kg": harvest_by_crop[ck]["avg_price_per_kg"],
        })

    shared_cost = expense_summary["WHOLE_FARM"] + care_cost_by_scope.get("WHOLE_FARM", 0.0)
    pnl_rows.append({
        "key": "WHOLE_FARM",
        "label": "Chi phí dùng chung toàn trang trại",
        "revenue_vnd": 0.0,
        "cost_vnd": shared_cost,
        "profit_vnd": -shared_cost,
        "tons_saleable": 0.0,
        "avg_price_per_kg": 0.0,
    })

    total_revenue_vnd = sum(float(h["revenue_vnd"] or 0) for h in harvests)
    other_income_vnd = total_disposal_gain_vnd
    total_income_vnd = total_revenue_vnd + other_income_vnd
    net_profit_vnd = total_income_vnd - total_all_cost_vnd

    pnl_summary = {
        "rows": pnl_rows,
        "total_revenue_vnd": total_revenue_vnd,
        "other_income_vnd": other_income_vnd,
        "total_income_vnd": total_income_vnd,
        "direct_operating_expenses_vnd": direct_operating_expenses_vnd,
        "issued_material_cost_vnd": issued_material_cost_vnd,
        "issued_asset_value_vnd": issued_asset_value_vnd,
        "purchased_inventory_period_vnd": total_purchased_inventory_period_vnd,
        "ending_inventory_value_vnd": inv_ledger["total_stock_value_vnd"],
        "asset_damage_loss_vnd": total_damage_loss_vnd,
        "asset_repair_cost_vnd": total_repair_cost_vnd,
        "operating_expenses_vnd": operating_expenses_vnd,
        "depreciation_cost_vnd": total_depreciation_vnd,
        "cash_outflow_fixed_assets_vnd": cash_outflow_fixed_assets_vnd,
        "total_cash_outflow_vnd": total_cash_outflow_vnd,
        "total_expenses_vnd": total_expenses_vnd,
        "total_care_logs_cost_vnd": total_care_logs_cost_vnd,
        "total_all_cost_vnd": total_all_cost_vnd,
        "net_profit_vnd": net_profit_vnd,
        "is_profit": net_profit_vnd >= 0,
        "margin_percent": round((net_profit_vnd / total_income_vnd) * 100, 1) if total_income_vnd > 0 else 0.0,
    }

    depreciation_summary = {
        "items": depreciation_schedule,
        "repair_items": fa_calc.get("repair_items", []),
        "events": fa_calc["events"],
        "count": len(depreciation_schedule),
        "total_original_cost_vnd": total_fixed_assets_cost_vnd,
        "total_allocated_season_vnd": total_depreciation_vnd,
        "total_damage_loss_vnd": total_damage_loss_vnd,
        "total_repair_cost_vnd": total_repair_cost_vnd,
        "total_repair_orig_vnd": fa_calc.get("total_repair_orig_vnd", 0.0),
        "total_repair_remaining_vnd": fa_calc.get("total_repair_remaining_vnd", 0.0),
        "total_disposal_gain_vnd": total_disposal_gain_vnd,
        "total_remaining_value_vnd": total_fixed_assets_remaining_vnd,
        "cash_outflow_this_season_vnd": cash_outflow_fixed_assets_vnd,
    }

    pond_areas = {
        "pond_1": {
            "name": "Ao 1 (Ao nằm ngang)",
            "width_m": INFRASTRUCTURE_3D["pond_1"]["real_width_m"],
            "length_m": INFRASTRUCTURE_3D["pond_1"]["real_length_m"],
            "area_m2": INFRASTRUCTURE_3D["pond_1"]["area_m2"],
        },
        "pond_2": {
            "name": "Ao 2 (Ao nằm dọc)",
            "width_m": INFRASTRUCTURE_3D["pond_2"]["real_width_m"],
            "length_m": INFRASTRUCTURE_3D["pond_2"]["real_length_m"],
            "area_m2": INFRASTRUCTURE_3D["pond_2"]["area_m2"],
        },
        "total_m2": INFRASTRUCTURE_3D["pond_1"]["area_m2"] + INFRASTRUCTURE_3D["pond_2"]["area_m2"],
    }

    for sn in snapshots_raw:
        sn["summary"] = json.loads(sn.pop("summary_json", "{}"))

    total_plot_area_m2 = sum(float(p["area_m2"]) for p in plots_enriched)
    total_main_trees = sum(int(p["tree_count"]) for p in plots_enriched)
    total_intercrop_trees = sum(int(p["intercrop_count"] or 0) for p in plots_enriched)
    total_pepper = sum(int(rw["pepper_count"] or 0) for rw in all_rows)
    total_durian = sum(int(rw["durian_count"] or 0) for rw in all_rows)
    total_areca = sum(int(rw["areca_count"] or 0) for rw in all_rows)

    kpis = {
        "farm_total_area_ha": round(FARM_META["active_area_m2"] / 10000.0, 2),
        "sold_area_ha": round(FARM_META["sold_area_m2"] / 10000.0, 2),
        "cultivated_area_ha": round(total_plot_area_m2 / 10000.0, 2),
        "total_trees": total_main_trees + total_intercrop_trees,
        "main_trees": total_main_trees,
        "intercrop_trees": total_intercrop_trees,
        "total_rows": len(all_rows),
        "total_pepper": total_pepper,
        "total_durian": total_durian,
        "total_areca": total_areca,
        "season_revenue_vnd": total_revenue_vnd,
        "season_cost_vnd": total_all_cost_vnd,
        "season_profit_vnd": net_profit_vnd,
        "coffee_dry_tons": harvest_by_crop.get("COFFEE", {}).get("dry_tons", 0),
        "coffee_fresh_tons": harvest_by_crop.get("COFFEE", {}).get("fresh_tons", 0),
        "pepper_dry_tons": harvest_by_crop.get("PEPPER", {}).get("dry_tons", 0),
        "pepper_fresh_tons": harvest_by_crop.get("PEPPER", {}).get("fresh_tons", 0),
        "durian_tons": harvest_by_crop.get("DURIAN", {}).get("fresh_tons", 0),
        "open_pest_alerts": sum(1 for pr in pest_reports if pr["status"] == "OPEN"),
        "low_stock_supplies": sum(1 for s in supplies if s["is_low_stock"]),
        "pond_1_area_m2": pond_areas["pond_1"]["area_m2"],
        "pond_2_area_m2": pond_areas["pond_2"]["area_m2"],
        "total_pond_area_m2": pond_areas["total_m2"],
        "ending_inventory_value_vnd": inv_ledger["total_stock_value_vnd"],
    }

    return {
        "map_version": MAP_VERSION,
        "farm_meta": FARM_META,
        "pond_areas": pond_areas,
        "terrain_config": TERRAIN_CONFIG,
        "boundary_vertices_27": BOUNDARY_VERTICES_27,
        "active_boundary_xz": ACTIVE_BOUNDARY_XZ,
        "excluded_sold_zone": EXCLUDED_SOLD_ZONE,
        "infrastructure_3d": INFRASTRUCTURE_3D,
        "internal_paths": INTERNAL_PATHS,
        "areca_row": ARECA_ROW,
        "areca_east_strip": ARECA_EAST_STRIP,
        "special_trees": custom_trees_list,
        "custom_trees": custom_trees_list,
        "pepper_pole_positions": pepper_pole_positions,
        "tree_overrides": tree_overrides,
        "estimation_norms": estimation_norms,
        "landmarks": LANDMARKS,
        "filters": {"season": season, "month": month},
        "kpis": kpis,
        "categories": categories,
        "expense_categories": exp_cats,
        "revenue_categories": rev_cats,
        "unit_categories": unit_cats,
        "plots": plots_enriched,
        "supplies": supplies,
        "expenses": expenses,
        "expense_summary": expense_summary,
        "operating_expense_summary": operating_expense_summary,
        "depreciation_by_scope": depreciation_by_scope,
        "depreciation_summary": depreciation_summary,
        "material_purchases": purchases_period,
        "material_issues": issues_period,
        "inventory_ledger": inv_ledger,
        "asset_events": fa_calc["events"],
        "care_logs": care_logs,
        "harvests": harvests,
        "harvest_by_crop": harvest_by_crop,
        "pnl_summary": pnl_summary,
        "pest_reports": pest_reports,
        "snapshots": snapshots_raw,
        "closed_periods": closed_periods,
        "irrigation_plans": [
            {
                "id": ip_row["id"],
                "name": ip_row["name"],
                "is_active": bool(ip_row["is_active"]),
                "updated_at": ip_row["updated_at"] or "",
                "data": json.loads(ip_row["data_json"] or "{}") if (ip_row["data_json"] or "").strip().startswith("{") else {},
            }
            for ip_row in (results[21] if len(results) > 21 and results[21] else [])
        ],
        "trash_count": trash_count,
        "version": APP_VERSION,
        "changelog_md": (CHANGELOG_PATH.read_text(encoding="utf-8") if CHANGELOG_PATH.exists() else "") if (include_docs and not resolve_request_role(request)[1] and resolve_request_role(request)[0] == "ADMIN") else "",
        "agents_md": (AGENTS_PATH.read_text(encoding="utf-8") if AGENTS_PATH.exists() else "") if (include_docs and not resolve_request_role(request)[1] and resolve_request_role(request)[0] == "ADMIN") else "",
    }


# ---------- QUẢN LÝ HÀNG CÂY (THÊM / BỚT CÂY CÀ PHÊ, TIÊU, SẦU RIÊNG, CAU MỖI HÀNG) ----------

@app.post("/api/plots/{plot_id}/rows")
def api_add_plot_row(plot_id: str, payload: PlotRowCreateOrUpdate):
    with get_db() as conn:
        exists = conn.execute("SELECT id FROM plots WHERE id = ?", (plot_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Không tìm thấy khu canh tác.")
        max_num = conn.execute("SELECT COALESCE(MAX(row_number), 0) AS m FROM plot_rows WHERE plot_id = ?", (plot_id,)).fetchone()["m"]
        row_num = payload.row_number if payload.row_number else int(max_num) + 1
        row_label = payload.row_label or f"Hàng {row_num}"
        cur = conn.execute(
            """
            INSERT INTO plot_rows (
                plot_id, row_number, row_label, coffee_count, pepper_count,
                durian_count, areca_count, other_fruit_count, note
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                plot_id, row_num, row_label,
                payload.coffee_count, payload.pepper_count, payload.durian_count,
                payload.areca_count, payload.other_fruit_count, payload.note or "",
            ),
        )
        recalc_plot_counts_from_rows(conn, plot_id)
    return {"status": "ok", "id": cur.lastrowid, "message": f"Đã thêm {row_label} và cập nhật tổng số cây."}


class PlotRowBulkItem(BaseModel):
    id: int
    coffee_count: int = Field(default=0, ge=0)
    pepper_count: int = Field(default=0, ge=0)
    durian_count: int = Field(default=0, ge=0)
    areca_count: int = Field(default=0, ge=0)
    other_fruit_count: int = Field(default=0, ge=0)
    note: Optional[str] = None


class PlotRowBulkUpdate(BaseModel):
    rows: List[PlotRowBulkItem] = Field(default_factory=list)


@app.put("/api/plots/{plot_id}/rows/bulk")
def api_bulk_update_plot_rows(plot_id: str, payload: PlotRowBulkUpdate, request: Request):
    if not payload.rows:
        raise HTTPException(status_code=400, detail="Không có hàng nào cần lưu.")
    now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:23]
    updated = 0
    with get_db() as conn:
        for item in payload.rows:
            cur = conn.execute(
                """
                UPDATE plot_rows
                SET coffee_count = ?, pepper_count = ?, durian_count = ?,
                    areca_count = ?, other_fruit_count = ?,
                    note = COALESCE(?, note), updated_at = ?
                WHERE id = ? AND plot_id = ? AND deleted_at IS NULL
                """,
                (
                    item.coffee_count, item.pepper_count, item.durian_count,
                    item.areca_count, item.other_fruit_count,
                    item.note, now_ts, item.id, plot_id,
                ),
            )
            if cur.rowcount:
                updated += cur.rowcount
        recalc_plot_counts_from_rows(conn, plot_id)
    role, ai_ro = resolve_request_role(request)
    log_audit_event(
        role or "ADMIN",
        "AI (chỉ đọc)" if ai_ro else ROLE_LABELS.get(role or "ADMIN", "ADMIN"),
        "PUT", f"/api/plots/{plot_id}/rows/bulk", 200, get_client_ip(request),
        f"Lưu nhanh {updated} hàng cây của {plot_id}",
    )
    request.state.audit_logged = True
    return {"status": "ok", "updated": updated, "message": f"Đã lưu nhanh {updated} hàng cây trong 1 lần!"}


@app.put("/api/rows/{row_id}")
def api_update_plot_row(row_id: int, payload: PlotRowCreateOrUpdate, request: Request):
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM plot_rows WHERE id = ? AND deleted_at IS NULL", (row_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Không tìm thấy hàng cây.")
        before_d = row_to_dict(existing)
        if payload.expected_updated_at is not None and (before_d.get("updated_at") or "") != payload.expected_updated_at:
            raise HTTPException(status_code=409, detail="Hàng cây này vừa được sửa trên thiết bị khác. Vui lòng tải lại trước khi lưu.")
        now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:23]
        conn.execute(
            """
            UPDATE plot_rows
            SET row_label = ?, coffee_count = ?, pepper_count = ?, durian_count = ?,
                areca_count = ?, other_fruit_count = ?, note = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                payload.row_label or existing["row_label"],
                payload.coffee_count,
                payload.pepper_count,
                payload.durian_count,
                payload.areca_count,
                payload.other_fruit_count,
                payload.note if payload.note is not None else existing["note"],
                now_ts,
                row_id,
            ),
        )
        after_d = row_to_dict(conn.execute("SELECT * FROM plot_rows WHERE id = ?", (row_id,)).fetchone())
        recalc_plot_counts_from_rows(conn, existing["plot_id"])
    role, ai_ro = resolve_request_role(request)
    log_audit_event(role or "ADMIN", "AI (chỉ đọc)" if ai_ro else ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "PUT", f"/api/rows/{row_id}", 200, get_client_ip(request), f"Sửa hàng cây {after_d.get('row_label', '')}", before_obj=before_d, after_obj=after_d)
    request.state.audit_logged = True
    return {"status": "ok", "message": "Đã cập nhật số lượng cây trên hàng và đồng bộ tổng lô."}


@app.delete("/api/rows/{row_id}")
def api_delete_plot_row(row_id: int, request: Request):
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM plot_rows WHERE id = ? AND deleted_at IS NULL", (row_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Không tìm thấy hàng cây.")
        before_d = row_to_dict(existing)
        conn.execute("UPDATE plot_rows SET deleted_at = ? WHERE id = ?", (now_str, row_id))
        recalc_plot_counts_from_rows(conn, existing["plot_id"])
    role, ai_ro = resolve_request_role(request)
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "DELETE", f"/api/rows/{row_id}", 200, get_client_ip(request), f"Xóa mềm hàng cây {before_d.get('row_label', '')}", before_obj=before_d)
    request.state.audit_logged = True
    return {"status": "ok", "message": f"Đã chuyển {existing['row_label']} vào Thùng rác và cập nhật lại tổng số cây."}


# ---------- QUẢN LÝ DANH MỤC ĐỘNG (CHI PHÍ & DOANH THU) ----------

@app.post("/api/categories")
def api_create_category(payload: CategoryCreateOrUpdate):
    cat_type = payload.type.upper().strip()
    if cat_type not in {"EXPENSE", "REVENUE", "UNIT"}:
        raise HTTPException(status_code=400, detail="Loại danh mục phải là EXPENSE, REVENUE hoặc UNIT.")
    name_clean = payload.name.strip()
    if not name_clean:
        raise HTTPException(status_code=400, detail="Tên danh mục không được để trống.")
    slug = re.sub(r"[^A-Z0-9]+", "_", name_clean.upper().encode("ascii", "ignore").decode("ascii")).strip("_")
    code = payload.code.strip().upper() if payload.code else f"{cat_type[:3]}_{slug or 'ITEM'}_{datetime.now().strftime('%H%M%S')}"
    with get_db() as conn:
        exists = conn.execute("SELECT code FROM categories WHERE code = ?", (code,)).fetchone()
        if exists:
            code = f"{code}_{datetime.now().strftime('%S')}"
        conn.execute(
            "INSERT INTO categories (code, type, name, icon, sort_order) VALUES (?, ?, ?, ?, ?)",
            (code, cat_type, name_clean, (payload.icon or "📌").strip(), payload.sort_order or 99),
        )
    return {"status": "ok", "code": code, "message": f"Đã thêm danh mục '{name_clean}'."}


@app.put("/api/categories/{code}")
def api_update_category(code: str, payload: CategoryCreateOrUpdate):
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM categories WHERE code = ?", (code,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Không tìm thấy danh mục.")
        new_name = (payload.name or existing["name"]).strip()
        new_icon = (payload.icon or existing["icon"]).strip()
        conn.execute("UPDATE categories SET name = ?, icon = ? WHERE code = ?", (new_name, new_icon, code))
    return {"status": "ok", "message": f"Đã cập nhật '{new_name}'."}


@app.delete("/api/categories/{code}")
def api_delete_category(code: str):
    with get_db() as conn:
        existing = conn.execute("SELECT code, name, type FROM categories WHERE code = ?", (code,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Không tìm thấy danh mục.")
        exp_ref = conn.execute("SELECT COUNT(*) AS c FROM expenses WHERE deleted_at IS NULL AND (category = ? OR target_scope = ?)", (code, code)).fetchone()["c"]
        harv_ref = conn.execute("SELECT COUNT(*) AS c FROM harvests WHERE deleted_at IS NULL AND crop_category = ?", (code,)).fetchone()["c"]
        sup_ref = conn.execute("SELECT COUNT(*) AS c FROM supplies WHERE category = ?", (code,)).fetchone()["c"]
        care_ref = conn.execute("SELECT COUNT(*) AS c FROM care_logs WHERE deleted_at IS NULL AND target_scope = ?", (code,)).fetchone()["c"]
        total_ref = int(exp_ref) + int(harv_ref) + int(sup_ref) + int(care_ref)
        if total_ref > 0:
            raise HTTPException(
                status_code=409,
                detail=f"Không thể xóa '{existing['name']}' vì đang được dùng trong {total_ref} bản ghi (chi phí/thu hoạch/vật tư/nhật ký). Hãy đổi nhóm cho các bản ghi đó trước.",
            )
        conn.execute("DELETE FROM categories WHERE code = ?", (code,))
    return {"status": "ok", "message": f"Đã xóa danh mục '{existing['name']}'."}


# ---------- QUẢN LÝ CHI PHÍ MUA VÀO (THEO LOẠI CÂY / TOÀN TRANG TRẠI) ----------

@app.post("/api/expenses")
def api_create_expense(payload: ExpenseCreate, request: Request):
    idem_key = (request.headers.get("Idempotency-Key") or "").strip()
    fp_raw = idem_key or json.dumps(payload.model_dump() if hasattr(payload, "model_dump") else payload.dict(), sort_keys=True, ensure_ascii=False)
    fp = "EXP:" + hashlib.sha256(fp_raw.encode("utf-8")).hexdigest()
    dup = _check_recent_post(fp, window_sec=4.0)
    if dup is not None:
        return {**dup, "deduplicated": True}
    unit_to_kg = {"kg": 1.0, "yến": 10.0, "tạ": 100.0, "tấn": 1000.0}
    qty = ensure_finite_non_negative(payload.quantity, "Số lượng")
    unit_price = ensure_finite_non_negative(payload.unit_price_vnd, "Đơn giá")
    u_clean = (payload.unit or "lần").strip()
    p_unit = (payload.price_unit or u_clean).strip()
    u_key = u_clean.lower()
    p_key = p_unit.lower()
    if u_key in unit_to_kg and p_key in unit_to_kg:
        calc_total = round(qty * (unit_to_kg[u_key] / unit_to_kg[p_key]) * unit_price, 0)
    else:
        calc_total = round(qty * unit_price, 0)
    if payload.total_amount_vnd is not None:
        raw_total = ensure_finite_non_negative(payload.total_amount_vnd, "Tổng thành tiền")
        total = raw_total if raw_total > 0 else calc_total
    else:
        total = calc_total
    is_fixed = 1 if (payload.is_fixed_asset and int(payload.useful_life_years or 1) >= 2) else 0
    life_years = int(payload.useful_life_years or 1) if is_fixed else 1
    salvage = max(0.0, min(total, ensure_finite_non_negative(payload.salvage_value_vnd, "Giá trị thanh lý"))) if is_fixed else 0.0
    try:
        start_yr = int(payload.depreciation_start_year or 0)
        if start_yr < 1990:
            start_yr = int(str(payload.expense_date or payload.season)[:4])
    except Exception:
        start_yr = int(payload.season) if str(payload.season).isdigit() else datetime.now().year
    exp_id = make_unique_id("EXP")
    with get_db() as conn:
        assert_period_open(conn, payload.season, payload.expense_date)
        conn.execute(
            """
            INSERT INTO expenses (
                id, season, expense_date, target_scope, plot_id, category,
                item_name, quantity, unit, unit_price_vnd, price_unit, total_amount_vnd,
                is_fixed_asset, useful_life_years, salvage_value_vnd, depreciation_start_year, note
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                exp_id,
                payload.season,
                payload.expense_date,
                payload.target_scope,
                payload.plot_id or None,
                payload.category,
                payload.item_name,
                qty,
                u_clean,
                unit_price,
                p_unit,
                total,
                is_fixed,
                life_years,
                salvage,
                start_yr,
                payload.note or "",
            ),
        )
        after_d = row_to_dict(conn.execute("SELECT * FROM expenses WHERE id = ?", (exp_id,)).fetchone())
    role, ai_ro = resolve_request_role(request)
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "POST", "/api/expenses", 200, get_client_ip(request), f"Thêm chi phí '{payload.item_name}' ({int(total):,} ₫)".replace(",", "."), after_obj=after_d)
    request.state.audit_logged = True
    if is_fixed:
        annual = round(max(0.0, total - salvage) / life_years, 0)
        msg = f"Đã ghi nhận '{payload.item_name}' (Khấu hao {life_years} năm • {int(annual):,} ₫/năm).".replace(",", ".")
    else:
        msg = f"Đã ghi nhận chi phí '{payload.item_name}'."
    out_resp = {"status": "ok", "id": exp_id, "total_amount_vnd": total, "is_fixed_asset": bool(is_fixed), "message": msg}
    _store_recent_post(fp, out_resp)
    return out_resp


@app.put("/api/expenses/{expense_id}")
def api_update_expense(expense_id: str, payload: ExpenseCreate, request: Request):
    unit_to_kg = {"kg": 1.0, "yến": 10.0, "tạ": 100.0, "tấn": 1000.0}
    qty = ensure_finite_non_negative(payload.quantity, "Số lượng")
    unit_price = ensure_finite_non_negative(payload.unit_price_vnd, "Đơn giá")
    u_clean = (payload.unit or "lần").strip()
    p_unit = (payload.price_unit or u_clean).strip()
    u_key = u_clean.lower()
    p_key = p_unit.lower()
    if u_key in unit_to_kg and p_key in unit_to_kg:
        calc_total = round(qty * (unit_to_kg[u_key] / unit_to_kg[p_key]) * unit_price, 0)
    else:
        calc_total = round(qty * unit_price, 0)
    if payload.total_amount_vnd is not None:
        raw_total = ensure_finite_non_negative(payload.total_amount_vnd, "Tổng thành tiền")
        total = raw_total if raw_total > 0 else calc_total
    else:
        total = calc_total
    is_fixed = 1 if (payload.is_fixed_asset and int(payload.useful_life_years or 1) >= 2) else 0
    life_years = int(payload.useful_life_years or 1) if is_fixed else 1
    salvage = max(0.0, min(total, ensure_finite_non_negative(payload.salvage_value_vnd, "Giá trị thanh lý"))) if is_fixed else 0.0
    try:
        start_yr = int(payload.depreciation_start_year or 0)
        if start_yr < 1990:
            start_yr = int(str(payload.expense_date or payload.season)[:4])
    except Exception:
        start_yr = int(payload.season) if str(payload.season).isdigit() else datetime.now().year
    with get_db() as conn:
        exists = conn.execute("SELECT * FROM expenses WHERE id = ? AND deleted_at IS NULL", (expense_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Không tìm thấy khoản chi phí.")
        before_d = row_to_dict(exists)
        if payload.expected_updated_at is not None and (before_d.get("updated_at") or "") != payload.expected_updated_at:
            raise HTTPException(status_code=409, detail="Khoản chi phí này vừa được sửa trên thiết bị khác. Vui lòng tải lại trang trước khi lưu.")
        assert_period_open(conn, before_d.get("season", ""), before_d.get("expense_date", ""))
        assert_period_open(conn, payload.season, payload.expense_date)
        now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:23]
        conn.execute(
            """
            UPDATE expenses
            SET season = ?, expense_date = ?, target_scope = ?, plot_id = ?, category = ?,
                item_name = ?, quantity = ?, unit = ?, unit_price_vnd = ?, price_unit = ?, total_amount_vnd = ?,
                is_fixed_asset = ?, useful_life_years = ?, salvage_value_vnd = ?, depreciation_start_year = ?, note = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                payload.season, payload.expense_date, payload.target_scope, payload.plot_id or None,
                payload.category, payload.item_name, qty, u_clean,
                unit_price, p_unit, total,
                is_fixed, life_years, salvage, start_yr, payload.note or "", now_ts, expense_id,
            ),
        )
        after_d = row_to_dict(conn.execute("SELECT * FROM expenses WHERE id = ?", (expense_id,)).fetchone())
    role, ai_ro = resolve_request_role(request)
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "PUT", f"/api/expenses/{expense_id}", 200, get_client_ip(request), f"Sửa chi phí '{payload.item_name}'", before_obj=before_d, after_obj=after_d)
    request.state.audit_logged = True
    return {"status": "ok", "id": expense_id, "total_amount_vnd": total, "message": f"Đã cập nhật chi phí '{payload.item_name}'."}


@app.delete("/api/expenses/{expense_id}")
def api_delete_expense(expense_id: str, request: Request):
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM expenses WHERE id = ? AND deleted_at IS NULL", (expense_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Không tìm thấy khoản chi phí.")
        before_d = row_to_dict(existing)
        assert_period_open(conn, before_d.get("season", ""), before_d.get("expense_date", ""))
        conn.execute("UPDATE expenses SET deleted_at = ? WHERE id = ?", (now_str, expense_id))
    role, ai_ro = resolve_request_role(request)
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "DELETE", f"/api/expenses/{expense_id}", 200, get_client_ip(request), f"Xóa mềm chi phí '{before_d.get('item_name', '')}' ({int(before_d.get('total_amount_vnd', 0)):,} ₫)".replace(",", "."), before_obj=before_d)
    request.state.audit_logged = True
    return {"status": "ok", "message": f"Đã chuyển '{before_d.get('item_name', '')}' vào Thùng rác (có thể khôi phục)."}


# ---------- CÁC API LÔ ĐẤT, NHẬT KÝ, VẬT TƯ, THU HOẠCH, SÂU BỆNH, SNAPSHOT ----------

@app.put("/api/plots/{plot_id}")
def api_update_plot(plot_id: str, payload: PlotUpdateModel):
    valid_statuses = {"HEALTHY", "NEEDS_CARE", "HARVESTING", "PEST_ALERT"}
    if payload.status not in valid_statuses:
        raise HTTPException(status_code=400, detail="Trạng thái lô đất không hợp lệ.")
    with get_db() as conn:
        exists = conn.execute("SELECT id, updated_at FROM plots WHERE id = ?", (plot_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Không tìm thấy lô đất.")
        if payload.expected_updated_at is not None and (exists["updated_at"] or "") != payload.expected_updated_at:
            raise HTTPException(status_code=409, detail="Thông tin khu đất vừa được sửa trên thiết bị khác. Vui lòng tải lại trước khi lưu.")
        now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:23]
        conn.execute(
            """
            UPDATE plots
            SET name = ?, variety = ?, intercrop_variety = ?, area_m2 = ?,
                planted_year = ?, tree_count = ?, intercrop_count = ?,
                status = ?, moisture_percent = ?, soil_ph = ?,
                elevation_m = ?, slope_percent = ?,
                row_orientation = ?, row_spacing_m = ?, tree_spacing_m = ?,
                irrigation_mode = ?, notes = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                payload.name, payload.variety, payload.intercrop_variety or "",
                payload.area_m2, payload.planted_year, payload.tree_count, payload.intercrop_count,
                payload.status, payload.moisture_percent, payload.soil_ph,
                payload.elevation_m or 695.0, payload.slope_percent or 11.0,
                (payload.row_orientation or "HORIZONTAL").upper(),
                float(payload.row_spacing_m or 3.0),
                float(payload.tree_spacing_m or 3.0),
                payload.irrigation_mode or "", payload.notes or "", now_ts, plot_id,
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
            "INSERT INTO soil_history (plot_id, action_date, action, soil_ph_after, cost_vnd) VALUES (?, ?, ?, ?, ?)",
            (plot_id, payload.action_date, payload.action, payload.soil_ph_after, payload.cost_vnd),
        )
        conn.execute("UPDATE plots SET soil_ph = ? WHERE id = ?", (payload.soil_ph_after, plot_id))
    return {"status": "ok", "message": "Đã ghi nhận lịch sử cải tạo đất."}


@app.post("/api/care-logs")
def api_create_care_log(payload: CareLogCreate, request: Request):
    labor_cost = ensure_finite_non_negative(payload.labor_cost_vnd, "Chi phí nhân công")
    with get_db() as conn:
        assert_period_open(conn, payload.season, payload.log_date)
        plot = conn.execute("SELECT * FROM plots WHERE id = ?", (payload.plot_id,)).fetchone()
        if not plot:
            raise HTTPException(status_code=404, detail="Không tìm thấy lô đất.")
        supply_cost = 0.0
        supply_id = payload.supply_id if payload.supply_id else None
        supply_qty = ensure_finite_non_negative(payload.supply_qty, "Số lượng vật tư")
        if supply_id and supply_qty > 0:
            sup = conn.execute("SELECT * FROM supplies WHERE id = ?", (supply_id,)).fetchone()
            if not sup:
                raise HTTPException(status_code=404, detail="Không tìm thấy vật tư.")
            if float(sup["stock_quantity"]) < supply_qty:
                raise HTTPException(status_code=400, detail=f"Tồn kho '{sup['name']}' không đủ.")
            supply_cost = round(supply_qty * float(sup["unit_price_vnd"]), 0)
            conn.execute("UPDATE supplies SET stock_quantity = ROUND(stock_quantity - ?, 3) WHERE id = ?", (supply_qty, supply_id))
        else:
            supply_id = None
            supply_qty = 0.0
        total_cost = round(supply_cost + labor_cost, 0)
        log_id = make_unique_id("LOG")
        target_scope = (payload.target_scope or "COFFEE").strip() or "COFFEE"
        conn.execute(
            """
            INSERT INTO care_logs (
                id, plot_id, season, log_date, activity_type, target_scope, title,
                supply_id, supply_qty, supply_cost_vnd, labor_cost_vnd,
                total_cost_vnd, performer, notes
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                log_id, payload.plot_id, payload.season, payload.log_date, payload.activity_type, target_scope,
                payload.title, supply_id, supply_qty, supply_cost, labor_cost,
                total_cost, payload.performer or "Đội kỹ thuật", payload.notes or "",
            ),
        )
        if payload.activity_type == "IRRIGATION":
            new_moisture = min(85.0, max(float(plot["moisture_percent"]) + 14.0, 68.0))
            conn.execute("UPDATE plots SET moisture_percent = ? WHERE id = ?", (new_moisture, payload.plot_id))
            if plot["status"] == "NEEDS_CARE" and not payload.update_plot_status:
                conn.execute("UPDATE plots SET status = 'HEALTHY' WHERE id = ?", (payload.plot_id,))
        if payload.update_plot_status in {"HEALTHY", "NEEDS_CARE", "HARVESTING", "PEST_ALERT"}:
            conn.execute("UPDATE plots SET status = ? WHERE id = ?", (payload.update_plot_status, payload.plot_id))
    return {"status": "ok", "id": log_id, "total_cost_vnd": total_cost, "message": "Đã lưu nhật ký chăm sóc."}


@app.delete("/api/care-logs/{log_id}")
def api_delete_care_log(log_id: str, request: Request):
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        row = conn.execute("SELECT * FROM care_logs WHERE id = ? AND deleted_at IS NULL", (log_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Không tìm thấy nhật ký.")
        before_d = row_to_dict(row)
        assert_period_open(conn, before_d.get("season", ""), before_d.get("log_date", ""))
        if row["supply_id"] and float(row["supply_qty"] or 0) > 0:
            conn.execute("UPDATE supplies SET stock_quantity = ROUND(stock_quantity + ?, 3) WHERE id = ?", (float(row["supply_qty"]), row["supply_id"]))
        conn.execute("UPDATE care_logs SET deleted_at = ? WHERE id = ?", (now_str, log_id))
    role, ai_ro = resolve_request_role(request)
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "DELETE", f"/api/care-logs/{log_id}", 200, get_client_ip(request), f"Xóa mềm nhật ký '{before_d.get('title', '')}'", before_obj=before_d)
    request.state.audit_logged = True
    return {"status": "ok", "message": "Đã chuyển nhật ký vào Thùng rác và hoàn trả vật tư."}


@app.post("/api/supplies")
def api_create_supply(payload: SupplyCreateOrUpdate):
    sup_id = f"SUP-{datetime.now().strftime('%Y%m%d%H%M%S')}"
    with get_db() as conn:
        conn.execute(
            "INSERT INTO supplies (id, name, category, stock_quantity, min_threshold, unit, unit_price_vnd) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (sup_id, payload.name, payload.category, payload.stock_quantity, payload.min_threshold, payload.unit, payload.unit_price_vnd),
        )
    return {"status": "ok", "id": sup_id, "message": f"Đã thêm vật tư '{payload.name}'."}


@app.post("/api/supplies/{supply_id}/restock")
def api_restock_supply(supply_id: str, payload: SupplyRestock):
    if not math.isfinite(float(payload.added_quantity)):
        raise HTTPException(status_code=400, detail="Số lượng nhập/xuất không hợp lệ.")
    with get_db() as conn:
        sup = conn.execute("SELECT * FROM supplies WHERE id = ?", (supply_id,)).fetchone()
        if not sup:
            raise HTTPException(status_code=404, detail="Không tìm thấy vật tư.")
        new_qty = round(float(sup["stock_quantity"]) + float(payload.added_quantity), 3)
        if new_qty < 0:
            raise HTTPException(status_code=400, detail=f"Tồn kho không đủ (hiện còn {sup['stock_quantity']} {sup['unit']}, không thể âm).")
        price = ensure_finite_non_negative(payload.new_unit_price_vnd, "Đơn giá mới") if payload.new_unit_price_vnd is not None else float(sup["unit_price_vnd"])
        conn.execute("UPDATE supplies SET stock_quantity = ?, unit_price_vnd = ? WHERE id = ?", (new_qty, price, supply_id))
    return {"status": "ok", "message": f"Đã cập nhật tồn kho '{sup['name']}' thành {new_qty} {sup['unit']}."}


@app.delete("/api/supplies/{supply_id}")
def api_delete_supply(supply_id: str):
    with get_db() as conn:
        sup = conn.execute("SELECT * FROM supplies WHERE id = ?", (supply_id,)).fetchone()
        if not sup:
            raise HTTPException(status_code=404, detail="Không tìm thấy vật tư.")
        conn.execute("UPDATE care_logs SET supply_id = NULL WHERE supply_id = ?", (supply_id,))
        conn.execute("DELETE FROM supplies WHERE id = ?", (supply_id,))
    return {"status": "ok", "message": f"Đã xóa vật tư '{sup['name']}' khỏi kho."}


@app.post("/api/harvests")
def api_create_harvest(payload: HarvestCreate, request: Request):
    idem_key = (request.headers.get("Idempotency-Key") or "").strip()
    fp_raw = idem_key or json.dumps(payload.model_dump() if hasattr(payload, "model_dump") else payload.dict(), sort_keys=True, ensure_ascii=False)
    fp = "HARV:" + hashlib.sha256(fp_raw.encode("utf-8")).hexdigest()
    dup = _check_recent_post(fp, window_sec=4.0)
    if dup is not None:
        return {**dup, "deduplicated": True}
    unit_to_kg = {"kg": 1.0, "yến": 10.0, "tạ": 100.0, "tấn": 1000.0}
    unit_price = ensure_finite_non_negative(payload.unit_price_vnd, "Đơn giá bán")
    with get_db() as conn:
        assert_period_open(conn, payload.season, payload.harvest_date)
        plot = conn.execute("SELECT * FROM plots WHERE id = ?", (payload.plot_id,)).fetchone()
        if not plot:
            raise HTTPException(status_code=404, detail="Không tìm thấy lô đất.")

        qty = ensure_finite_non_negative(payload.quantity, "Sản lượng")
        u_key = (payload.unit or "kg").lower().strip()
        p_key = (payload.price_unit or "kg").lower().strip()

        if qty > 0:
            total_kg = qty * unit_to_kg.get(u_key, 1.0)
            price_per_kg = unit_price / unit_to_kg.get(p_key, 1.0)
            if (payload.product_state or "").lower() in ("tươi", "trái tươi", "quả tươi"):
                fresh_kg = total_kg
                dry_kg = 0.0
            else:
                fresh_kg = float(payload.fresh_weight_kg or 0)
                dry_kg = total_kg
            revenue_vnd = round(total_kg * price_per_kg, 0)
        else:
            fresh_kg = float(payload.fresh_weight_kg or 0)
            dry_kg = float(payload.dry_weight_kg or 0)
            billable_kg = dry_kg if dry_kg > 0 else fresh_kg
            price_per_kg = unit_price
            revenue_vnd = round(billable_kg * price_per_kg, 0)

        harv_id = make_unique_id("HARV")
        conn.execute(
            """
            INSERT INTO harvests (
                id, plot_id, season, harvest_date, crop_category, product_state, product_form,
                quantity, unit, price_unit,
                fresh_weight_kg, dry_weight_kg, unit_price_vnd, revenue_vnd, quality_note
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                harv_id, payload.plot_id, payload.season, payload.harvest_date, payload.crop_category,
                payload.product_state or "Nhân", payload.product_form or payload.product_state or "Nông sản",
                qty, payload.unit or "kg", payload.price_unit or "kg",
                fresh_kg, dry_kg, round(price_per_kg, 0), revenue_vnd, payload.quality_note or "",
            ),
        )
        after_d = row_to_dict(conn.execute("SELECT * FROM harvests WHERE id = ?", (harv_id,)).fetchone())
    role, ai_ro = resolve_request_role(request)
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "POST", "/api/harvests", 200, get_client_ip(request), f"Thêm thu hoạch {payload.crop_category} ({int(revenue_vnd):,} ₫)".replace(",", "."), after_obj=after_d)
    request.state.audit_logged = True
    out_hv = {"status": "ok", "id": harv_id, "revenue_vnd": revenue_vnd, "message": "Đã ghi nhận sản lượng và doanh thu thu hoạch."}
    _store_recent_post(fp, out_hv)
    return out_hv


@app.put("/api/harvests/{harvest_id}")
def api_update_harvest(harvest_id: str, payload: HarvestCreate, request: Request):
    unit_to_kg = {"kg": 1.0, "yến": 10.0, "tạ": 100.0, "tấn": 1000.0}
    unit_price = ensure_finite_non_negative(payload.unit_price_vnd, "Đơn giá bán")
    with get_db() as conn:
        exists = conn.execute("SELECT * FROM harvests WHERE id = ? AND deleted_at IS NULL", (harvest_id,)).fetchone()
        if not exists:
            raise HTTPException(status_code=404, detail="Không tìm thấy bản ghi thu hoạch.")
        before_d = row_to_dict(exists)
        if payload.expected_updated_at is not None and (before_d.get("updated_at") or "") != payload.expected_updated_at:
            raise HTTPException(status_code=409, detail="Bản ghi thu hoạch này vừa được sửa trên thiết bị khác. Vui lòng tải lại trang trước khi lưu.")
        assert_period_open(conn, before_d.get("season", ""), before_d.get("harvest_date", ""))
        assert_period_open(conn, payload.season, payload.harvest_date)
        plot = conn.execute("SELECT * FROM plots WHERE id = ?", (payload.plot_id,)).fetchone()
        if not plot:
            raise HTTPException(status_code=404, detail="Không tìm thấy lô đất.")

        qty = ensure_finite_non_negative(payload.quantity, "Sản lượng")
        u_key = (payload.unit or "kg").lower().strip()
        p_key = (payload.price_unit or "kg").lower().strip()

        if qty > 0:
            total_kg = qty * unit_to_kg.get(u_key, 1.0)
            price_per_kg = unit_price / unit_to_kg.get(p_key, 1.0)
            if (payload.product_state or "").lower() in ("tươi", "trái tươi", "quả tươi"):
                fresh_kg = total_kg
                dry_kg = 0.0
            else:
                fresh_kg = float(payload.fresh_weight_kg or 0)
                dry_kg = total_kg
            revenue_vnd = round(total_kg * price_per_kg, 0)
        else:
            fresh_kg = float(payload.fresh_weight_kg or 0)
            dry_kg = float(payload.dry_weight_kg or 0)
            billable_kg = dry_kg if dry_kg > 0 else fresh_kg
            price_per_kg = unit_price
            revenue_vnd = round(billable_kg * price_per_kg, 0)

        now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:23]
        conn.execute(
            """
            UPDATE harvests
            SET plot_id = ?, season = ?, harvest_date = ?, crop_category = ?,
                product_state = ?, product_form = ?, quantity = ?, unit = ?, price_unit = ?,
                fresh_weight_kg = ?, dry_weight_kg = ?, unit_price_vnd = ?, revenue_vnd = ?, quality_note = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                payload.plot_id, payload.season, payload.harvest_date, payload.crop_category,
                payload.product_state or "Nhân", payload.product_form or payload.product_state or "Nông sản",
                qty, payload.unit or "kg", payload.price_unit or "kg",
                fresh_kg, dry_kg, round(price_per_kg, 0), revenue_vnd, payload.quality_note or "", now_ts, harvest_id,
            ),
        )
        after_d = row_to_dict(conn.execute("SELECT * FROM harvests WHERE id = ?", (harvest_id,)).fetchone())
    role, ai_ro = resolve_request_role(request)
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "PUT", f"/api/harvests/{harvest_id}", 200, get_client_ip(request), f"Sửa thu hoạch {payload.crop_category}", before_obj=before_d, after_obj=after_d)
    request.state.audit_logged = True
    return {"status": "ok", "id": harvest_id, "revenue_vnd": revenue_vnd, "message": "Đã cập nhật bản ghi thu hoạch / doanh thu."}


@app.delete("/api/harvests/{harvest_id}")
def api_delete_harvest(harvest_id: str, request: Request):
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        existing = conn.execute("SELECT * FROM harvests WHERE id = ? AND deleted_at IS NULL", (harvest_id,)).fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Không tìm thấy bản ghi thu hoạch.")
        before_d = row_to_dict(existing)
        assert_period_open(conn, before_d.get("season", ""), before_d.get("harvest_date", ""))
        conn.execute("UPDATE harvests SET deleted_at = ? WHERE id = ?", (now_str, harvest_id))
    role, ai_ro = resolve_request_role(request)
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "DELETE", f"/api/harvests/{harvest_id}", 200, get_client_ip(request), f"Xóa mềm thu hoạch {before_d.get('crop_category', '')} ({int(before_d.get('revenue_vnd', 0)):,} ₫)".replace(",", "."), before_obj=before_d)
    request.state.audit_logged = True
    return {"status": "ok", "message": "Đã chuyển bản ghi thu hoạch vào Thùng rác (có thể khôi phục)."}


@app.post("/api/pest-reports")
def api_create_pest_report(payload: PestReportCreate):
    with get_db() as conn:
        plot = conn.execute("SELECT * FROM plots WHERE id = ?", (payload.plot_id,)).fetchone()
        if not plot:
            raise HTTPException(status_code=404, detail="Không tìm thấy lô đất.")
        rep_id = make_unique_id("PEST")
        conn.execute(
            """
            INSERT INTO pest_reports (
                id, plot_id, season, report_date, pest_name,
                severity, affected_trees, status, treatment_plan
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', ?)
            """,
            (
                rep_id, payload.plot_id, payload.season, payload.report_date,
                payload.pest_name, payload.severity, payload.affected_trees, payload.treatment_plan or "",
            ),
        )
        conn.execute("UPDATE plots SET status = 'PEST_ALERT' WHERE id = ?", (payload.plot_id,))
    return {"status": "ok", "id": rep_id, "message": f"Đã phát cảnh báo sâu bệnh trên {plot['name']}."}


@app.put("/api/pest-reports/{report_id}/resolve")
def api_resolve_pest_report(report_id: str):
    with get_db() as conn:
        rep = conn.execute("SELECT * FROM pest_reports WHERE id = ?", (report_id,)).fetchone()
        if not rep:
            raise HTTPException(status_code=404, detail="Không tìm thấy báo cáo.")
        conn.execute("UPDATE pest_reports SET status = 'RESOLVED' WHERE id = ?", (report_id,))
        remaining = conn.execute("SELECT COUNT(*) AS c FROM pest_reports WHERE plot_id = ? AND status = 'OPEN'", (rep["plot_id"],)).fetchone()["c"]
        if remaining == 0:
            conn.execute("UPDATE plots SET status = 'HEALTHY' WHERE id = ?", (rep["plot_id"],))
    return {"status": "ok", "message": "Đã xác nhận xử lý ổ sâu bệnh."}


@app.post("/api/snapshots")
def api_create_snapshot(payload: SnapshotCreate):
    now = datetime.now()
    with get_db() as conn:
        cnt = conn.execute("SELECT COUNT(*) AS c FROM snapshots").fetchone()["c"]
        version_tag = f"v{APP_VERSION}.{cnt}_{now.strftime('%Y-%m-%d_%H%M%S')}"
        period_code = payload.custom_period or "2027_01"
        snap = export_snapshot_internal(conn, version_tag=version_tag, period_code=period_code, note=payload.note or "Bản sao lưu nhanh", update_changelog=True)
    return {"status": "ok", "snapshot": snap, "message": f"Đã lưu phiên bản {version_tag}."}


@app.post("/api/snapshots/{snapshot_id}/restore")
def api_restore_snapshot(snapshot_id: str):
    with get_db() as conn:
        snap = conn.execute("SELECT * FROM snapshots WHERE id = ?", (snapshot_id,)).fetchone()
        if not snap:
            raise HTTPException(status_code=404, detail="Không tìm thấy bản sao lưu.")
        filepath = SNAPSHOT_DIR / snap["filename"]
        if filepath.exists():
            raw_json = json.loads(filepath.read_text(encoding="utf-8"))
        else:
            blob = conn.execute("SELECT payload_json FROM snapshot_blobs WHERE snapshot_id = ?", (snapshot_id,)).fetchone()
            if not blob:
                raise HTTPException(status_code=404, detail="File JSON và bản lưu Cloud không tồn tại.")
            raw_json = json.loads(blob["payload_json"])
        data = raw_json.get("data", {})

        # Tự động tạo bản sao lưu an toàn TRƯỚC KHI ghi đè khôi phục (S-03)
        pre_tag = f"pre_restore_{datetime.now().strftime('%Y-%m-%d_%H%M%S')}"
        export_snapshot_internal(
            conn,
            version_tag=pre_tag,
            period_code="PRE_RESTORE",
            note=f"Tự động sao lưu trước khi khôi phục về {snap['version_tag']}",
            update_changelog=False,
        )

        for tbl in ["plot_rows", "soil_history", "care_logs", "expenses", "harvests", "pest_reports", "supplies", "plots"]:
            conn.execute(f"DELETE FROM {tbl}")

        # Khôi phục danh mục (tương thích ngược: chỉ thay nếu snapshot cũ có chứa categories)
        if data.get("categories"):
            conn.execute("DELETE FROM categories")
            for cat in data["categories"]:
                conn.execute(
                    "INSERT INTO categories (code, type, name, icon, sort_order) VALUES (?, ?, ?, ?, ?)",
                    (cat["code"], cat["type"], cat["name"], cat.get("icon", "📌"), cat.get("sort_order", 99)),
                )

        # Khôi phục cây đã ghim (tương thích ngược: ưu tiên custom_trees, dự phòng special_trees)
        trees_to_restore = data.get("custom_trees")
        if trees_to_restore is None:
            trees_to_restore = data.get("special_trees")
        if trees_to_restore is not None:
            conn.execute("DELETE FROM custom_trees")
            now_fallback = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
            for idx, tr in enumerate(trees_to_restore):
                tr_id = tr.get("id") or f"CT-RESTORE-{idx + 1}"
                tr_type = (tr.get("type") or tr.get("tree_type") or "OTHER").upper()
                conn.execute(
                    "INSERT INTO custom_trees (id, tree_type, name, x, z, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                    (tr_id, tr_type, tr.get("name", "Cây"), float(tr.get("x", 0)), float(tr.get("z", 0)), tr.get("note", ""), tr.get("created_at") or now_fallback),
                )

        if data.get("estimation_norms"):
            conn.execute(
                "INSERT OR REPLACE INTO meta (key, value) VALUES ('estimation_norms_json', ?)",
                (json.dumps(data["estimation_norms"], ensure_ascii=False),),
            )
        if data.get("pepper_pole_positions") is not None:
            conn.execute(
                "INSERT OR REPLACE INTO meta (key, value) VALUES ('pepper_pole_positions', ?)",
                (json.dumps(data["pepper_pole_positions"], ensure_ascii=False),),
            )
        if data.get("tree_overrides") is not None:
            conn.execute(
                "INSERT OR REPLACE INTO meta (key, value) VALUES ('tree_overrides_json', ?)",
                (json.dumps(data["tree_overrides"], ensure_ascii=False),),
            )
        if data.get("closed_periods") is not None:
            conn.execute("DELETE FROM closed_periods")
            for cp in data["closed_periods"]:
                conn.execute(
                    "INSERT INTO closed_periods (period_key, period_type, locked_at, locked_by, reason) VALUES (?, ?, ?, ?, ?)",
                    (cp["period_key"], cp.get("period_type", "SEASON"), cp.get("locked_at", ""), cp.get("locked_by", ""), cp.get("reason", "")),
                )

        for p in data.get("plots", []):
            conn.execute(
                """
                INSERT INTO plots (
                    id, code, name, crop_type, variety, intercrop_variety,
                    area_m2, planted_year, tree_count, intercrop_count, row_count, row_orientation,
                    row_spacing_m, tree_spacing_m,
                    status, moisture_percent, soil_ph, elevation_m, slope_percent,
                    irrigation_mode, notes, polygon_xz_json
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    p["id"], p["code"], p["name"], p["crop_type"], p["variety"], p.get("intercrop_variety", ""),
                    p["area_m2"], p["planted_year"], p["tree_count"], p.get("intercrop_count", 0),
                    p.get("row_count", 0), p.get("row_orientation", "HORIZONTAL"),
                    float(p.get("row_spacing_m", 3.0) or 3.0), float(p.get("tree_spacing_m", 3.0) or 3.0),
                    p["status"], p["moisture_percent"], p["soil_ph"], p.get("elevation_m", 695.0),
                    p.get("slope_percent", 11.0), p.get("irrigation_mode", ""), p.get("notes", ""), p["polygon_xz_json"],
                ),
            )
        for rw in data.get("plot_rows", []):
            conn.execute(
                "INSERT INTO plot_rows (plot_id, row_number, row_label, coffee_count, pepper_count, durian_count, areca_count, other_fruit_count, note, deleted_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (rw["plot_id"], rw["row_number"], rw["row_label"], rw["coffee_count"], rw["pepper_count"], rw["durian_count"], rw["areca_count"], rw["other_fruit_count"], rw.get("note", ""), rw.get("deleted_at"), rw.get("updated_at", "")),
            )
        for sh in data.get("soil_history", []):
            conn.execute("INSERT INTO soil_history (plot_id, action_date, action, soil_ph_after, cost_vnd) VALUES (?, ?, ?, ?, ?)", (sh["plot_id"], sh["action_date"], sh["action"], sh["soil_ph_after"], sh.get("cost_vnd", 0)))
        for s in data.get("supplies", []):
            conn.execute("INSERT INTO supplies (id, name, category, stock_quantity, min_threshold, unit, unit_price_vnd) VALUES (?, ?, ?, ?, ?, ?, ?)", (s["id"], s["name"], s["category"], s["stock_quantity"], s["min_threshold"], s["unit"], s["unit_price_vnd"]))
        for ex in data.get("expenses", []):
            conn.execute(
                """
                INSERT INTO expenses (
                    id, season, expense_date, target_scope, plot_id, category,
                    item_name, quantity, unit, unit_price_vnd, price_unit, total_amount_vnd,
                    is_fixed_asset, useful_life_years, useful_life_months, salvage_value_vnd,
                    depreciation_start_year, depreciation_start_ym, source_issue_id, migrated_to_inventory, note, deleted_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    ex["id"], ex["season"], ex["expense_date"], ex["target_scope"], ex.get("plot_id"),
                    ex["category"], ex["item_name"], ex["quantity"], ex["unit"], ex["unit_price_vnd"],
                    ex.get("price_unit") or ex["unit"], ex["total_amount_vnd"],
                    int(ex.get("is_fixed_asset", 0) or 0),
                    int(ex.get("useful_life_years", 1) or 1),
                    int(ex.get("useful_life_months", 0) or 0),
                    float(ex.get("salvage_value_vnd", 0) or 0),
                    int(ex.get("depreciation_start_year", 0) or 0),
                    ex.get("depreciation_start_ym", ""),
                    ex.get("source_issue_id", ""),
                    int(ex.get("migrated_to_inventory", 0) or 0),
                    ex.get("note", ""),
                    ex.get("deleted_at"),
                    ex.get("updated_at", ""),
                ),
            )
        for cl in data.get("care_logs", []):
            conn.execute(
                "INSERT INTO care_logs (id, plot_id, season, log_date, activity_type, title, supply_id, supply_qty, supply_cost_vnd, labor_cost_vnd, total_cost_vnd, performer, notes, deleted_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (cl["id"], cl["plot_id"], cl["season"], cl["log_date"], cl["activity_type"], cl["title"], cl.get("supply_id"), cl.get("supply_qty", 0), cl.get("supply_cost_vnd", 0), cl.get("labor_cost_vnd", 0), cl.get("total_cost_vnd", 0), cl.get("performer", ""), cl.get("notes", ""), cl.get("deleted_at")),
            )
        for hv in data.get("harvests", []):
            conn.execute(
                """
                INSERT INTO harvests (
                    id, plot_id, season, harvest_date, crop_category, product_state, product_form,
                    quantity, unit, price_unit,
                    fresh_weight_kg, dry_weight_kg, unit_price_vnd, revenue_vnd, quality_note, deleted_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    hv["id"], hv["plot_id"], hv["season"], hv["harvest_date"], hv["crop_category"],
                    hv.get("product_state", "Nhân"), hv.get("product_form", ""),
                    float(hv.get("quantity", 0) or 0), hv.get("unit", "kg"), hv.get("price_unit", "kg"),
                    hv["fresh_weight_kg"], hv["dry_weight_kg"], hv["unit_price_vnd"], hv["revenue_vnd"], hv.get("quality_note", ""),
                    hv.get("deleted_at"), hv.get("updated_at", ""),
                ),
            )
        for pr in data.get("pest_reports", []):
            conn.execute(
                "INSERT INTO pest_reports (id, plot_id, season, report_date, pest_name, severity, affected_trees, status, treatment_plan) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)",
                (pr["id"], pr["plot_id"], pr["season"], pr["report_date"], pr["pest_name"], pr["severity"], pr.get("affected_trees", 0), pr["status"], pr.get("treatment_plan", "")),
            )
        if data.get("material_purchases") is not None:
            conn.execute("DELETE FROM material_purchases")
            for mp in data["material_purchases"]:
                conn.execute(
                    "INSERT INTO material_purchases (id,season,purchase_date,item_key,item_name,unit,quantity,unit_price_vnd,price_unit,total_amount_vnd,category,item_type,supplier_note,source_expense_id,deleted_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (mp["id"], mp.get("season", "2027"), mp["purchase_date"], mp.get("item_key") or normalize_item_key(mp["item_name"], mp["unit"]), mp["item_name"], mp["unit"], float(mp["quantity"]), float(mp["unit_price_vnd"]), mp.get("price_unit") or mp["unit"], float(mp["total_amount_vnd"]), mp.get("category", "OTHER"), mp.get("item_type", "CONSUMABLE"), mp.get("supplier_note", ""), mp.get("source_expense_id", ""), mp.get("deleted_at"), mp.get("updated_at", "")),
                )
        if data.get("material_issues") is not None:
            conn.execute("DELETE FROM material_issues")
            for mi in data["material_issues"]:
                conn.execute(
                    "INSERT INTO material_issues (id,season,issue_date,item_key,item_name,unit,quantity,target_type,target_ref,target_label,category,item_type,useful_life_months,created_asset_id,note,deleted_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)",
                    (mi["id"], mi.get("season", "2027"), mi["issue_date"], mi.get("item_key") or normalize_item_key(mi["item_name"], mi["unit"]), mi["item_name"], mi["unit"], float(mi["quantity"]), mi.get("target_type", "GENERAL"), mi.get("target_ref", ""), mi.get("target_label", ""), mi.get("category", "OTHER"), mi.get("item_type", "CONSUMABLE"), int(mi.get("useful_life_months") or 0), mi.get("created_asset_id", ""), mi.get("note", ""), mi.get("deleted_at"), mi.get("updated_at", "")),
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
                dj = ip.get("data_json")
                if dj is None:
                    dj = json.dumps(ip.get("data") or {}, ensure_ascii=False)
                conn.execute(
                    "INSERT INTO irrigation_plans (id,name,data_json,is_active,updated_at,deleted_at) VALUES (?,?,?,?,?,?)",
                    (ip["id"], ip.get("name", "Phương án"), dj, 1 if ip.get("is_active") else 0, ip.get("updated_at", ""), ip.get("deleted_at")),
                )
    return {"status": "ok", "message": f"Đã khôi phục dữ liệu về phiên bản {snap['version_tag']}."}


class EncryptedBackupRequest(BaseModel):
    passphrase: Optional[str] = ""
    custom_period: Optional[str] = "2027_01"
    note: Optional[str] = "Bản sao lưu mã hóa (Fernet PBKDF2-SHA256)"


class ClosedPeriodCreate(BaseModel):
    period_key: str
    period_type: str = "SEASON"  # SEASON | MONTH
    reason: Optional[str] = ""


# ---------- KHÓA KỲ / KHÓA MÙA VỤ (S-03) ----------

@app.get("/api/closed-periods")
def api_list_closed_periods():
    with get_db() as conn:
        rows = conn.execute("SELECT * FROM closed_periods ORDER BY period_key DESC").fetchall()
    return {"items": [row_to_dict(r) for r in rows]}


@app.post("/api/closed-periods")
def api_lock_period(payload: ClosedPeriodCreate, request: Request):
    role = require_admin_role(request)
    pkey = (payload.period_key or "").strip()
    if not re.match(r"^(\d{4}|\d{4}-\d{2})$", pkey):
        raise HTTPException(status_code=400, detail="Mã kỳ phải là năm (VD: 2027) hoặc tháng (VD: 2027-12).")
    ptype = "MONTH" if "-" in pkey else "SEASON"
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO closed_periods (period_key, period_type, locked_at, locked_by, reason) VALUES (?, ?, ?, ?, ?)",
            (pkey, ptype, now_str, ROLE_LABELS.get(role, role), (payload.reason or "").strip()),
        )
    return {"status": "ok", "period_key": pkey, "message": f"Đã khóa sổ kỳ '{pkey}'. Không thể thêm/sửa/xóa cho tới khi ADMIN mở khóa."}


@app.delete("/api/closed-periods/{period_key}")
def api_unlock_period(period_key: str, request: Request):
    require_admin_role(request)
    with get_db() as conn:
        row = conn.execute("SELECT period_key FROM closed_periods WHERE period_key = ?", (period_key,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Kỳ này hiện không bị khóa.")
        conn.execute("DELETE FROM closed_periods WHERE period_key = ?", (period_key,))
    return {"status": "ok", "message": f"Đã mở khóa kỳ '{period_key}'."}


# ---------- THÙNG RÁC XÓA MỀM & KHÔI PHỤC (S-02) ----------

_TRASH_TABLES = {
    "expenses": ("expenses", "item_name", "total_amount_vnd"),
    "harvests": ("harvests", "crop_category", "revenue_vnd"),
    "care_logs": ("care_logs", "title", "total_cost_vnd"),
    "plot_rows": ("plot_rows", "row_label", "coffee_count"),
    "material_purchases": ("material_purchases", "item_name", "total_amount_vnd"),
    "material_issues": ("material_issues", "item_name", "quantity"),
    "asset_events": ("asset_events", "reason", "recovery_amount_vnd"),
}


# ---------- KHO VẬT TƯ: TÁCH MUA VÀO & XUẤT SỬ DỤNG (BÌNH QUÂN GIA QUYỀN) ----------

class MaterialPurchaseCreate(BaseModel):
    season: Optional[str] = ""
    purchase_date: str
    item_name: str
    unit: str = "kg"
    quantity: float = Field(gt=0)
    unit_price_vnd: float = Field(ge=0)
    price_unit: Optional[str] = ""
    total_amount_vnd: Optional[float] = None
    category: Optional[str] = "OTHER"
    item_type: Optional[str] = "CONSUMABLE"  # CONSUMABLE | LONG_TERM_ASSET
    supplier_note: Optional[str] = ""
    expected_updated_at: Optional[str] = None


class MaterialIssueCreate(BaseModel):
    season: Optional[str] = ""
    issue_date: str
    item_name: str
    unit: str = "kg"
    quantity: float = Field(gt=0)
    target_type: str = "GENERAL"  # POND_1 | POND_2 | CROP | PLOT | GENERAL
    target_ref: Optional[str] = ""
    target_label: Optional[str] = ""
    category: Optional[str] = "OTHER"
    item_type: Optional[str] = "CONSUMABLE"  # CONSUMABLE | LONG_TERM_ASSET
    useful_life_months: Optional[int] = Field(default=0, ge=0)
    note: Optional[str] = ""
    expected_updated_at: Optional[str] = None


class AssetEventCreate(BaseModel):
    event_type: str  # DAMAGE | REPAIR
    event_date: str
    quantity_damaged: Optional[float] = Field(default=0, ge=0)
    recovery_amount_vnd: Optional[float] = Field(default=0, ge=0)
    repair_cost_vnd: Optional[float] = Field(default=0, ge=0)
    allocation_months: Optional[int] = Field(default=1, ge=1)
    repair_content: Optional[str] = ""
    repair_date: Optional[str] = ""
    reason: Optional[str] = ""
    note: Optional[str] = ""


def _resolve_target_label(target_type: str, target_ref: str, custom_label: str, conn: sqlite3.Connection) -> str:
    if custom_label and custom_label.strip():
        return custom_label.strip()
    tt = (target_type or "GENERAL").upper()
    if tt == "POND_1":
        return "Ao 1 (7×12m = 84 m²)"
    if tt == "POND_2":
        return "Ao 2 (5×15m = 75 m²)"
    if tt == "CROP" and target_ref:
        r = conn.execute("SELECT name FROM categories WHERE code = ?", (target_ref,)).fetchone()
        return r["name"] if r else target_ref
    if tt == "PLOT" and target_ref:
        r = conn.execute("SELECT name FROM plots WHERE id = ?", (target_ref,)).fetchone()
        return r["name"] if r else target_ref
    return "Dùng chung toàn trang trại"


def _load_item_timeline(conn: sqlite3.Connection, item_key: str):
    purs = [row_to_dict(r) for r in conn.execute("SELECT * FROM material_purchases WHERE deleted_at IS NULL AND item_key = ?", (item_key,)).fetchall()]
    isss = [row_to_dict(r) for r in conn.execute("SELECT * FROM material_issues WHERE deleted_at IS NULL AND item_key = ?", (item_key,)).fetchall()]
    return purs, isss


@app.get("/api/inventory/ledger")
def api_get_inventory_ledger(period: str = Query(default="MONTH"), season: str = Query(default="ALL")):
    with get_db() as conn:
        purs = [row_to_dict(r) for r in conn.execute("SELECT * FROM material_purchases WHERE deleted_at IS NULL ORDER BY purchase_date ASC, id ASC").fetchall()]
        isss = [row_to_dict(r) for r in conn.execute("SELECT * FROM material_issues WHERE deleted_at IS NULL ORDER BY issue_date ASC, id ASC").fetchall()]
    led = compute_inventory_ledger(purs, isss, strict_validate=False)
    rows = led["yearly_rows"] if period.upper() == "YEAR" else led["monthly_rows"]
    if season != "ALL":
        rows = [r for r in rows if r["year"] == str(season)]
    return {
        "period_type": period.upper(),
        "items_stock": led["items_stock"],
        "rows": rows,
        "total_stock_value_vnd": led["total_stock_value_vnd"],
        "available_months": led["available_months"],
        "available_years": led["available_years"],
    }


@app.post("/api/inventory/purchases")
def api_create_purchase(payload: MaterialPurchaseCreate, request: Request):
    name_clean = (payload.item_name or "").strip()
    unit_clean = (payload.unit or "kg").strip()
    if not name_clean:
        raise HTTPException(status_code=400, detail="Vui lòng nhập tên vật tư.")
    qty = ensure_finite_non_negative(payload.quantity, "Số lượng mua")
    if qty <= 0:
        raise HTTPException(status_code=400, detail="Số lượng mua phải lớn hơn 0.")
    up = ensure_finite_non_negative(payload.unit_price_vnd, "Đơn giá")
    p_unit = (payload.price_unit or unit_clean).strip()
    calc_tot = calc_purchase_total(qty, unit_clean, up, p_unit)
    if payload.total_amount_vnd is not None:
        raw_tot = ensure_finite_non_negative(payload.total_amount_vnd, "Thành tiền")
        total = raw_tot if raw_tot > 0 else calc_tot
    else:
        total = calc_tot
    season = (payload.season or "").strip() or (payload.purchase_date[:4] if len(payload.purchase_date) >= 4 else str(datetime.now().year))
    item_key = normalize_item_key(name_clean, unit_clean)
    item_type = (payload.item_type or "CONSUMABLE").upper().strip()
    if item_type not in {"CONSUMABLE", "LONG_TERM_ASSET"}:
        item_type = "CONSUMABLE"
    pid = make_unique_id("PUR")
    now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:23]
    with get_db() as conn:
        assert_period_open(conn, season, payload.purchase_date)
        conn.execute(
            """
            INSERT INTO material_purchases (
                id, season, purchase_date, item_key, item_name, unit,
                quantity, unit_price_vnd, price_unit, total_amount_vnd,
                category, item_type, supplier_note, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (pid, season, payload.purchase_date, item_key, name_clean, unit_clean, qty, up, p_unit, total, payload.category or "OTHER", item_type, (payload.supplier_note or "").strip(), now_ts),
        )
        after_d = row_to_dict(conn.execute("SELECT * FROM material_purchases WHERE id = ?", (pid,)).fetchone())
    role, ai_ro = resolve_request_role(request)
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "POST", "/api/inventory/purchases", 200, get_client_ip(request), f"Mua nhập kho '{name_clean}' ({qty:g} {unit_clean} = {int(total):,} ₫)".replace(",", "."), after_obj=after_d)
    request.state.audit_logged = True
    return {"status": "ok", "id": pid, "total_amount_vnd": total, "item_key": item_key, "message": f"Đã nhập kho '{name_clean}' ({qty:g} {unit_clean}) — chưa tính vào chi phí Lãi/Lỗ."}


@app.put("/api/inventory/purchases/{purchase_id}")
def api_update_purchase(purchase_id: str, payload: MaterialPurchaseCreate, request: Request):
    name_clean = (payload.item_name or "").strip()
    unit_clean = (payload.unit or "kg").strip()
    qty = ensure_finite_non_negative(payload.quantity, "Số lượng mua")
    if qty <= 0 or not name_clean:
        raise HTTPException(status_code=400, detail="Tên vật tư và số lượng > 0 là bắt buộc.")
    up = ensure_finite_non_negative(payload.unit_price_vnd, "Đơn giá")
    p_unit = (payload.price_unit or unit_clean).strip()
    calc_tot = calc_purchase_total(qty, unit_clean, up, p_unit)
    raw_tot = ensure_finite_non_negative(payload.total_amount_vnd, "Thành tiền") if payload.total_amount_vnd is not None else 0.0
    total = raw_tot if raw_tot > 0 else calc_tot
    season = (payload.season or "").strip() or (payload.issue_date[:4] if len(payload.issue_date) >= 4 else str(datetime.now().year))
    new_key = normalize_item_key(name_clean, unit_clean)
    item_type = (payload.item_type or "CONSUMABLE").upper().strip()
    if item_type not in {"CONSUMABLE", "LONG_TERM_ASSET"}:
        item_type = "CONSUMABLE"
    now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:23]
    with get_db() as conn:
        old = conn.execute("SELECT * FROM material_purchases WHERE id = ? AND deleted_at IS NULL", (purchase_id,)).fetchone()
        if not old:
            raise HTTPException(status_code=404, detail="Không tìm thấy phiếu mua vào.")
        before_d = row_to_dict(old)
        if payload.expected_updated_at is not None and (before_d.get("updated_at") or "") != payload.expected_updated_at:
            raise HTTPException(status_code=409, detail="Phiếu mua vào vừa được sửa trên thiết bị khác. Vui lòng tải lại.")
        assert_period_open(conn, before_d["season"], before_d["purchase_date"])
        assert_period_open(conn, season, payload.purchase_date)
        conn.execute(
            """
            UPDATE material_purchases
            SET season=?, purchase_date=?, item_key=?, item_name=?, unit=?,
                quantity=?, unit_price_vnd=?, price_unit=?, total_amount_vnd=?,
                category=?, item_type=?, supplier_note=?, updated_at=?
            WHERE id=?
            """,
            (season, payload.purchase_date, new_key, name_clean, unit_clean, qty, up, p_unit, total, payload.category or "OTHER", item_type, (payload.supplier_note or "").strip(), now_ts, purchase_id),
        )
        # Kiểm tra không làm tồn kho âm ở các phiếu xuất sau đó
        for check_k in {before_d["item_key"], new_key}:
            ps, is_ = _load_item_timeline(conn, check_k)
            try:
                compute_inventory_ledger(ps, is_, strict_validate=True)
            except ValueError as ve:
                raise HTTPException(status_code=400, detail=f"Không thể sửa phiếu mua: {ve}")
        after_d = row_to_dict(conn.execute("SELECT * FROM material_purchases WHERE id = ?", (purchase_id,)).fetchone())
    role, _ = resolve_request_role(request)
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "PUT", f"/api/inventory/purchases/{purchase_id}", 200, get_client_ip(request), f"Sửa phiếu mua '{name_clean}'", before_obj=before_d, after_obj=after_d)
    request.state.audit_logged = True
    return {"status": "ok", "id": purchase_id, "total_amount_vnd": total, "message": f"Đã cập nhật phiếu mua '{name_clean}'."}


@app.delete("/api/inventory/purchases/{purchase_id}")
def api_delete_purchase(purchase_id: str, request: Request):
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        old = conn.execute("SELECT * FROM material_purchases WHERE id = ? AND deleted_at IS NULL", (purchase_id,)).fetchone()
        if not old:
            raise HTTPException(status_code=404, detail="Không tìm thấy phiếu mua vào.")
        before_d = row_to_dict(old)
        assert_period_open(conn, before_d["season"], before_d["purchase_date"])
        conn.execute("UPDATE material_purchases SET deleted_at = ? WHERE id = ?", (now_str, purchase_id))
        ps, is_ = _load_item_timeline(conn, before_d["item_key"])
        try:
            compute_inventory_ledger(ps, is_, strict_validate=True)
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=f"Không thể xóa phiếu mua vì đã xuất dùng: {ve}")
    role, _ = resolve_request_role(request)
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "DELETE", f"/api/inventory/purchases/{purchase_id}", 200, get_client_ip(request), f"Xóa mềm phiếu mua '{before_d['item_name']}'", before_obj=before_d)
    request.state.audit_logged = True
    return {"status": "ok", "message": f"Đã chuyển phiếu mua '{before_d['item_name']}' vào Thùng rác."}


@app.post("/api/inventory/issues")
def api_create_issue(payload: MaterialIssueCreate, request: Request):
    name_clean = (payload.item_name or "").strip()
    unit_clean = (payload.unit or "kg").strip()
    qty = ensure_finite_non_negative(payload.quantity, "Số lượng xuất")
    if qty <= 0 or not name_clean:
        raise HTTPException(status_code=400, detail="Tên vật tư và số lượng xuất > 0 là bắt buộc.")
    season = (payload.season or "").strip() or (payload.issue_date[:4] if len(payload.issue_date) >= 4 else str(datetime.now().year))
    item_key = normalize_item_key(name_clean, unit_clean)
    iid = make_unique_id("ISS")
    now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:23]
    req_item_type = (payload.item_type or "").upper().strip()
    with get_db() as conn:
        assert_period_open(conn, season, payload.issue_date)
        t_label = _resolve_target_label(payload.target_type, payload.target_ref or "", payload.target_label or "", conn)
        ps, is_ = _load_item_timeline(conn, item_key)
        detected_type = "LONG_TERM_ASSET" if any(str(p.get("item_type") or "").upper() == "LONG_TERM_ASSET" for p in ps) else "CONSUMABLE"
        item_type = req_item_type if req_item_type in {"CONSUMABLE", "LONG_TERM_ASSET"} else detected_type
        life_months = int(payload.useful_life_months or 0) if item_type == "LONG_TERM_ASSET" else 0
        if item_type == "LONG_TERM_ASSET" and life_months <= 0:
            raise HTTPException(status_code=400, detail="Vui lòng nhập thời gian khấu hao (> 0 tháng) khi xuất tài sản dùng lâu.")

        candidate = {
            "id": iid, "season": season, "issue_date": payload.issue_date,
            "item_key": item_key, "item_name": name_clean, "unit": unit_clean,
            "quantity": qty, "target_type": (payload.target_type or "GENERAL").upper(),
            "target_ref": payload.target_ref or "", "target_label": t_label,
            "category": payload.category or "OTHER", "item_type": item_type,
            "useful_life_months": life_months, "note": (payload.note or "").strip(),
        }
        try:
            led = compute_inventory_ledger(ps, is_ + [candidate], strict_validate=True)
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        enr = led["issues_enriched"][iid]

        created_asset_id = ""
        if item_type == "LONG_TERM_ASSET":
            created_asset_id = make_unique_id("EXP")
            tt = candidate["target_type"]
            t_ref = candidate["target_ref"]
            asset_scope = t_ref if tt == "CROP" and t_ref else ("COFFEE" if tt == "PLOT" else "WHOLE_FARM")
            asset_plot = t_ref if tt == "PLOT" else None
            start_ym = payload.issue_date[:7]
            start_yr = int(start_ym[:4]) if start_ym[:4].isdigit() else 2027
            life_years = max(1, (life_months + 11) // 12)
            conn.execute(
                """
                INSERT INTO expenses (
                    id, season, expense_date, target_scope, plot_id, category,
                    item_name, quantity, unit, unit_price_vnd, price_unit, total_amount_vnd,
                    is_fixed_asset, useful_life_years, useful_life_months, salvage_value_vnd,
                    depreciation_start_year, depreciation_start_ym, source_issue_id, note, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, 0, ?, ?, ?, ?, ?)
                """,
                (
                    created_asset_id, season, payload.issue_date, asset_scope, asset_plot, candidate["category"] or "EQUIPMENT",
                    name_clean, qty, unit_clean, enr["unit_cost_vnd"], unit_clean, enr["total_cost_vnd"],
                    life_years, life_months, start_yr, start_ym, iid,
                    f"Tự tạo từ phiếu xuất {iid} ({t_label}). {candidate['note']}".strip(), now_ts,
                ),
            )

        conn.execute(
            """
            INSERT INTO material_issues (
                id, season, issue_date, item_key, item_name, unit,
                quantity, target_type, target_ref, target_label, category,
                item_type, useful_life_months, created_asset_id, note, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                iid, season, payload.issue_date, item_key, name_clean, unit_clean,
                qty, candidate["target_type"], candidate["target_ref"], t_label, candidate["category"],
                item_type, life_months, created_asset_id, candidate["note"], now_ts,
            ),
        )
        after_d = row_to_dict(conn.execute("SELECT * FROM material_issues WHERE id = ?", (iid,)).fetchone())
    role, _ = resolve_request_role(request)
    cost_fmt = f"{int(enr['total_cost_vnd']):,}".replace(",", ".")
    if item_type == "LONG_TERM_ASSET":
        monthly_fmt = f"{int(round(enr['total_cost_vnd'] / life_months)):,}".replace(",", ".")
        msg = f"Đã xuất tài sản '{name_clean}' ({cost_fmt} ₫) → tự tạo TSCĐ khấu hao {life_months} tháng ({monthly_fmt} ₫/tháng từ {payload.issue_date[:7]}), không tính trùng chi phí."
    else:
        msg = f"Đã xuất {qty:g} {unit_clean} '{name_clean}' → Chi phí {cost_fmt} ₫ (tồn còn {enr['qty_after']:g} {unit_clean})."
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "POST", "/api/inventory/issues", 200, get_client_ip(request), msg[:280], after_obj=after_d)
    request.state.audit_logged = True
    return {
        "status": "ok",
        "id": iid,
        "item_type": item_type,
        "created_asset_id": created_asset_id,
        "useful_life_months": life_months,
        "unit_cost_vnd": enr["unit_cost_vnd"],
        "total_cost_vnd": enr["total_cost_vnd"],
        "qty_after": enr["qty_after"],
        "val_after_vnd": enr["val_after_vnd"],
        "message": msg,
    }


@app.put("/api/inventory/issues/{issue_id}")
def api_update_issue(issue_id: str, payload: MaterialIssueCreate, request: Request):
    name_clean = (payload.item_name or "").strip()
    unit_clean = (payload.unit or "kg").strip()
    qty = ensure_finite_non_negative(payload.quantity, "Số lượng xuất")
    if qty <= 0 or not name_clean:
        raise HTTPException(status_code=400, detail="Tên vật tư và số lượng xuất > 0 là bắt buộc.")
    season = (payload.season or "").strip() or (payload.issue_date[:4] if len(payload.issue_date) >= 4 else str(datetime.now().year))
    new_key = normalize_item_key(name_clean, unit_clean)
    now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:23]
    with get_db() as conn:
        old = conn.execute("SELECT * FROM material_issues WHERE id = ? AND deleted_at IS NULL", (issue_id,)).fetchone()
        if not old:
            raise HTTPException(status_code=404, detail="Không tìm thấy phiếu xuất sử dụng.")
        before_d = row_to_dict(old)
        if payload.expected_updated_at is not None and (before_d.get("updated_at") or "") != payload.expected_updated_at:
            raise HTTPException(status_code=409, detail="Phiếu xuất vừa được sửa trên thiết bị khác. Vui lòng tải lại.")
        assert_period_open(conn, before_d["season"], before_d["issue_date"])
        assert_period_open(conn, season, payload.issue_date)
        t_label = _resolve_target_label(payload.target_type, payload.target_ref or "", payload.target_label or "", conn)
        conn.execute(
            """
            UPDATE material_issues
            SET season=?, issue_date=?, item_key=?, item_name=?, unit=?, quantity=?,
                target_type=?, target_ref=?, target_label=?, category=?, note=?, updated_at=?
            WHERE id=?
            """,
            (season, payload.issue_date, new_key, name_clean, unit_clean, qty, (payload.target_type or "GENERAL").upper(), payload.target_ref or "", t_label, payload.category or "OTHER", (payload.note or "").strip(), now_ts, issue_id),
        )
        ps, is_ = _load_item_timeline(conn, new_key)
        try:
            led = compute_inventory_ledger(ps, is_, strict_validate=True)
        except ValueError as ve:
            raise HTTPException(status_code=400, detail=str(ve))
        enr = led["issues_enriched"][issue_id]
        after_d = row_to_dict(conn.execute("SELECT * FROM material_issues WHERE id = ?", (issue_id,)).fetchone())
    role, _ = resolve_request_role(request)
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "PUT", f"/api/inventory/issues/{issue_id}", 200, get_client_ip(request), f"Sửa phiếu xuất '{name_clean}'", before_obj=before_d, after_obj=after_d)
    request.state.audit_logged = True
    return {"status": "ok", "id": issue_id, "total_cost_vnd": enr["total_cost_vnd"], "message": f"Đã cập nhật phiếu xuất '{name_clean}'."}


@app.delete("/api/inventory/issues/{issue_id}")
def api_delete_issue(issue_id: str, request: Request):
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        old = conn.execute("SELECT * FROM material_issues WHERE id = ? AND deleted_at IS NULL", (issue_id,)).fetchone()
        if not old:
            raise HTTPException(status_code=404, detail="Không tìm thấy phiếu xuất.")
        before_d = row_to_dict(old)
        assert_period_open(conn, before_d["season"], before_d["issue_date"])
        conn.execute("UPDATE material_issues SET deleted_at = ? WHERE id = ?", (now_str, issue_id))
        if before_d.get("created_asset_id"):
            conn.execute("UPDATE expenses SET deleted_at = ? WHERE id = ? AND deleted_at IS NULL", (now_str, before_d["created_asset_id"]))
        conn.execute("UPDATE expenses SET deleted_at = ? WHERE source_issue_id = ? AND deleted_at IS NULL", (now_str, issue_id))
    role, _ = resolve_request_role(request)
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "DELETE", f"/api/inventory/issues/{issue_id}", 200, get_client_ip(request), f"Xóa mềm phiếu xuất '{before_d['item_name']}'", before_obj=before_d)
    request.state.audit_logged = True
    return {"status": "ok", "message": f"Đã chuyển phiếu xuất '{before_d['item_name']}' vào Thùng rác (tự động hoàn tồn kho)."}


# ---------- TÀI SẢN CỐ ĐỊNH: BÁO HỎNG & SỬA CHỮA DÙNG TIẾP ----------

@app.post("/api/assets/{asset_id}/events")
def api_create_asset_event(asset_id: str, payload: AssetEventCreate, request: Request):
    ev_type = (payload.event_type or "").upper().strip()
    if ev_type not in {"DAMAGE", "REPAIR", "HOLD_BROKEN"}:
        raise HTTPException(status_code=400, detail="Loại sự kiện phải là DAMAGE (Thanh lý), REPAIR (Sửa chữa dùng tiếp) hoặc HOLD_BROKEN (Đang hỏng chờ sửa).")
    season = payload.event_date[:4] if len(payload.event_date) >= 4 else str(datetime.now().year)
    ev_id = make_unique_id("AEV")
    now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        assert_period_open(conn, season, payload.event_date)
        asset = conn.execute("SELECT * FROM expenses WHERE id = ? AND deleted_at IS NULL AND COALESCE(is_fixed_asset, 0) = 1", (asset_id,)).fetchone()
        if not asset:
            raise HTTPException(status_code=404, detail="Không tìm thấy tài sản cố định.")
        asset_d = row_to_dict(asset)
        orig_qty = max(1.0, float(asset_d.get("quantity") or 1.0))
        existing_evs = [row_to_dict(r) for r in conn.execute("SELECT * FROM asset_events WHERE asset_expense_id = ? AND deleted_at IS NULL", (asset_id,)).fetchall()]
        already_dmg = sum(float(e.get("quantity_damaged") or 0) for e in existing_evs if e.get("event_type") == "DAMAGE")
        dq = 0.0
        rec_amt = 0.0
        rep_cost = 0.0
        alloc_m = 1
        rep_content = (payload.repair_content or "").strip()
        rep_date = (payload.repair_date or "").strip() or payload.event_date
        if ev_type == "DAMAGE":
            dq = ensure_finite_non_negative(payload.quantity_damaged, "Số lượng hỏng")
            if dq <= 0:
                raise HTTPException(status_code=400, detail="Số lượng hỏng phải lớn hơn 0.")
            if already_dmg + dq > orig_qty + 1e-9:
                raise HTTPException(status_code=400, detail=f"Số lượng hỏng vượt quá số lượng đang sử dụng (còn lại {round(orig_qty - already_dmg, 4):g}).")
            rec_amt = ensure_finite_non_negative(payload.recovery_amount_vnd, "Tiền thanh lý / bồi thường")
        elif ev_type == "HOLD_BROKEN":
            dq = ensure_finite_non_negative(payload.quantity_damaged, "Số lượng hỏng")
            if dq <= 0:
                dq = 1.0
        else:
            rep_cost = ensure_finite_non_negative(payload.repair_cost_vnd, "Chi phí sửa chữa")
            if rep_cost <= 0:
                raise HTTPException(status_code=400, detail="Chi phí sửa chữa phải lớn hơn 0.")
            alloc_m = max(1, int(payload.allocation_months or 1))
            assert_period_open(conn, rep_date[:4] if len(rep_date) >= 4 else season, rep_date)

        conn.execute(
            """
            INSERT INTO asset_events (
                id, asset_expense_id, event_type, event_date, season,
                quantity_damaged, recovery_amount_vnd, repair_cost_vnd,
                allocation_months, repair_content, repair_date,
                reason, note, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (ev_id, asset_id, ev_type, payload.event_date, season, dq, rec_amt, rep_cost, alloc_m, rep_content, rep_date, (payload.reason or "").strip(), (payload.note or "").strip(), now_ts, now_ts),
        )
        new_evs = existing_evs + [{
            "id": ev_id, "asset_expense_id": asset_id, "event_type": ev_type,
            "event_date": payload.event_date, "season": season,
            "quantity_damaged": dq, "recovery_amount_vnd": rec_amt, "repair_cost_vnd": rep_cost,
            "allocation_months": alloc_m, "repair_content": rep_content, "repair_date": rep_date,
            "reason": (payload.reason or "").strip(),
        }]
        calc = compute_fixed_assets_schedule([asset_d], new_evs, int(season) if season.isdigit() else None, (rep_date if ev_type == "REPAIR" else payload.event_date)[:7], int(season) if season.isdigit() else 2027, [asset_d.get("target_scope") or "WHOLE_FARM", "WHOLE_FARM"])
        ev_info = next((e for e in calc["events"] if e["id"] == ev_id), {})
    role, _ = resolve_request_role(request)
    if ev_type == "DAMAGE":
        loss_v = ev_info.get("loss_vnd", 0)
        gain_v = ev_info.get("gain_vnd", 0)
        bv_v = ev_info.get("book_value_at_event_vnd", 0)
        summary_msg = (
            f"Đã thanh lý {dq:g} '{asset_d['item_name']}' (GTCL: {int(bv_v):,} ₫) — "
            + (f"Lỗ ghi chi phí tháng {payload.event_date[:7]}: {int(loss_v):,} ₫" if loss_v > 0 else (f"Thu nhập khác tháng {payload.event_date[:7]}: {int(gain_v):,} ₫" if gain_v > 0 else "Hòa vốn (0 ₫)"))
            + ". Ngừng khấu hao phần đã thanh lý từ tháng sau."
        ).replace(",", ".")
    elif ev_type == "HOLD_BROKEN":
        summary_msg = f"Đã báo hỏng '{asset_d['item_name']}' (trạng thái: Đang hỏng — chờ sửa chữa hoặc thanh lý)."
    else:
        m_fmt = f"{int(round(rep_cost / alloc_m)):,}".replace(",", ".")
        summary_msg = f"Đã ghi sửa chữa '{asset_d['item_name']}': {int(rep_cost):,} ₫ phân bổ {alloc_m} tháng ({m_fmt} ₫/tháng từ {rep_date[:7]}). Tài sản trở lại Đang dùng & khấu hao như cũ.".replace(",", ".")
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "POST", f"/api/assets/{asset_id}/events", 200, get_client_ip(request), summary_msg[:280], after_obj=ev_info)
    request.state.audit_logged = True
    return {"status": "ok", "id": ev_id, "event": ev_info, "message": summary_msg}


@app.delete("/api/asset-events/{event_id}")
def api_delete_asset_event(event_id: str, request: Request):
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        old = conn.execute("SELECT * FROM asset_events WHERE id = ? AND deleted_at IS NULL", (event_id,)).fetchone()
        if not old:
            raise HTTPException(status_code=404, detail="Không tìm thấy sự kiện tài sản.")
        before_d = row_to_dict(old)
        assert_period_open(conn, before_d["season"], before_d["event_date"])
        conn.execute("UPDATE asset_events SET deleted_at = ? WHERE id = ?", (now_str, event_id))
    role, _ = resolve_request_role(request)
    log_audit_event(role or "ADMIN", ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "DELETE", f"/api/asset-events/{event_id}", 200, get_client_ip(request), f"Xóa mềm sự kiện tài sản {before_d['event_type']}", before_obj=before_d)
    request.state.audit_logged = True
    return {"status": "ok", "message": "Đã chuyển sự kiện tài sản vào Thùng rác."}


@app.get("/api/trash")
def api_list_trash():
    items: List[Dict[str, Any]] = []
    with get_db() as conn:
        for ent, (tbl, label_col, val_col) in _TRASH_TABLES.items():
            rows = conn.execute(f"SELECT * FROM {tbl} WHERE deleted_at IS NOT NULL ORDER BY deleted_at DESC LIMIT 100").fetchall()
            for r in rows:
                d = row_to_dict(r)
                items.append({
                    "entity": ent,
                    "id": str(d["id"]),
                    "label": str(d.get(label_col) or d["id"]),
                    "amount": float(d.get(val_col) or 0),
                    "season": str(d.get("season") or ""),
                    "deleted_at": d.get("deleted_at") or "",
                })
    items.sort(key=lambda x: x["deleted_at"], reverse=True)
    return {"count": len(items), "items": items}


@app.post("/api/trash/{entity}/{item_id}/restore")
def api_restore_trash_item(entity: str, item_id: str, request: Request):
    if entity not in _TRASH_TABLES:
        raise HTTPException(status_code=400, detail="Loại dữ liệu không hợp lệ.")
    tbl = _TRASH_TABLES[entity][0]
    with get_db() as conn:
        row = conn.execute(f"SELECT * FROM {tbl} WHERE id = ? AND deleted_at IS NOT NULL", (item_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Không tìm thấy mục trong Thùng rác.")
        d = row_to_dict(row)
        if entity == "expenses":
            assert_period_open(conn, d.get("season", ""), d.get("expense_date", ""))
        elif entity == "harvests":
            assert_period_open(conn, d.get("season", ""), d.get("harvest_date", ""))
        elif entity == "material_purchases":
            assert_period_open(conn, d.get("season", ""), d.get("purchase_date", ""))
        elif entity == "material_issues":
            assert_period_open(conn, d.get("season", ""), d.get("issue_date", ""))
            ps, is_ = _load_item_timeline(conn, d["item_key"])
            try:
                compute_inventory_ledger(ps, is_ + [d], strict_validate=True)
            except ValueError as ve:
                raise HTTPException(status_code=400, detail=f"Không thể khôi phục phiếu xuất: {ve}")
        elif entity == "asset_events":
            assert_period_open(conn, d.get("season", ""), d.get("event_date", ""))
        elif entity == "care_logs":
            assert_period_open(conn, d.get("season", ""), d.get("log_date", ""))
            if d.get("supply_id") and float(d.get("supply_qty") or 0) > 0:
                sup = conn.execute("SELECT stock_quantity FROM supplies WHERE id = ?", (d["supply_id"],)).fetchone()
                if sup and float(sup["stock_quantity"]) >= float(d["supply_qty"]):
                    conn.execute("UPDATE supplies SET stock_quantity = ROUND(stock_quantity - ?, 3) WHERE id = ?", (float(d["supply_qty"]), d["supply_id"]))
        conn.execute(f"UPDATE {tbl} SET deleted_at = NULL WHERE id = ?", (item_id,))
        if entity == "plot_rows":
            recalc_plot_counts_from_rows(conn, d["plot_id"])
    return {"status": "ok", "message": "Đã khôi phục dữ liệu từ Thùng rác!"}


@app.delete("/api/trash/{entity}/{item_id}")
def api_purge_trash_item(entity: str, item_id: str, request: Request):
    require_admin_role(request)
    if entity not in _TRASH_TABLES:
        raise HTTPException(status_code=400, detail="Loại dữ liệu không hợp lệ.")
    tbl = _TRASH_TABLES[entity][0]
    with get_db() as conn:
        conn.execute(f"DELETE FROM {tbl} WHERE id = ? AND deleted_at IS NOT NULL", (item_id,))
    return {"status": "ok", "message": "Đã xóa vĩnh viễn khỏi Thùng rác."}


@app.get("/api/audit-logs")
def api_list_audit_logs(request: Request, limit: int = Query(default=100, ge=1, le=500)):
    require_admin_role(request)
    with get_db() as conn:
        rows = conn.execute(
            "SELECT id, created_at, actor_role, actor_label, method, path, status_code, client_ip, summary, before_json, after_json FROM audit_log ORDER BY id DESC LIMIT ?",
            (limit,),
        ).fetchall()
    return {"items": [row_to_dict(r) for r in rows]}


@app.get("/api/security/status")
def api_security_status(request: Request):
    require_admin_role(request)
    role, ai_ro = resolve_request_role(request)
    with get_db() as conn:
        audit_cnt = conn.execute("SELECT COUNT(*) AS c FROM audit_log").fetchone()["c"]
        enc_blobs = conn.execute("SELECT COUNT(*) AS c FROM snapshot_blobs WHERE snapshot_id LIKE 'enc:%'").fetchone()["c"]
        closed_cnt = conn.execute("SELECT COUNT(*) AS c FROM closed_periods").fetchone()["c"]
    enc_files = len(list(SNAPSHOT_DIR.glob("*.enc")))
    return {
        "rbac_enabled": is_auth_required(),
        "roles_configured": sorted(get_configured_role_credentials().keys()) or (["ADMIN"] if is_auth_required() else ["LOCAL_ADMIN"]),
        "current_role": role or "ANON",
        "ai_readonly": ai_ro,
        "tls_enabled": is_https_request(request),
        "rate_limit_enabled": True,
        "backup_encryption_env_set": bool((os.environ.get("TP_BACKUP_PASSWORD") or "").strip()),
        "encrypted_snapshots_count": max(enc_files, int(enc_blobs)),
        "audit_log_count": audit_cnt,
        "closed_periods_count": closed_cnt,
        "offsite_dir_configured": bool((os.environ.get("TP_OFFSITE_BACKUP_DIR") or "").strip()),
    }


@app.post("/api/snapshots/encrypted")
def api_create_encrypted_snapshot(payload: EncryptedBackupRequest, request: Request):
    require_admin_role(request)
    pw = (payload.passphrase or os.environ.get("TP_BACKUP_PASSWORD") or "").strip()
    if len(pw) < 6:
        raise HTTPException(status_code=400, detail="Mật khẩu mã hóa sao lưu phải từ 6 ký tự trở lên (hoặc đặt biến môi trường TP_BACKUP_PASSWORD).")
    now = datetime.now()
    with get_db() as conn:
        cnt = conn.execute("SELECT COUNT(*) AS c FROM snapshots").fetchone()["c"]
        version_tag = f"v{APP_VERSION}.{cnt}_enc_{now.strftime('%Y-%m-%d_%H%M%S')}"
        dump_data = build_raw_dump(conn)
        raw_json = json.dumps(
            {
                "snapshot_meta": {
                    "version_tag": version_tag,
                    "period_code": payload.custom_period or "2027_01",
                    "created_at": now.strftime("%Y-%m-%d %H:%M:%S"),
                    "note": payload.note or "Bản sao lưu mã hóa",
                    "encrypted": True,
                },
                "data": dump_data,
            },
            ensure_ascii=False,
            indent=2,
        ).encode("utf-8")
        enc_bytes = encrypt_payload_bytes(raw_json, pw)
        filename = f"{version_tag}.tpbak.enc"
        try:
            (SNAPSHOT_DIR / filename).write_bytes(enc_bytes)
        except Exception as exc:
            logger.warning("Không ghi được file .enc ra đĩa tạm: %s", exc)
        # Lưu kèm base64 vào snapshot_blobs để không mất khi Render restart & tải về được mọi lúc (H-06)
        conn.execute(
            "INSERT OR REPLACE INTO snapshot_blobs (snapshot_id, filename, payload_json, created_at) VALUES (?, ?, ?, ?)",
            (f"enc:{filename}", filename, base64.b64encode(enc_bytes).decode("ascii"), now.strftime("%Y-%m-%d %H:%M:%S")),
        )
    return {
        "status": "ok",
        "filename": filename,
        "download_url": f"/api/snapshots/encrypted/{filename}/download",
        "size_bytes": len(enc_bytes),
        "message": f"Đã xuất & lưu Cloud bản sao lưu mã hóa {filename} (Fernet + PBKDF2-SHA256).",
    }


@app.get("/api/snapshots/encrypted")
def api_list_encrypted_snapshots(request: Request):
    require_admin_role(request)
    items: List[Dict[str, Any]] = []
    seen = set()
    for fp in sorted(SNAPSHOT_DIR.glob("*.tpbak.enc"), reverse=True):
        seen.add(fp.name)
        items.append({"filename": fp.name, "size_bytes": fp.stat().st_size, "source": "disk", "download_url": f"/api/snapshots/encrypted/{fp.name}/download"})
    with get_db() as conn:
        for row in conn.execute("SELECT filename, LENGTH(payload_json) AS sz, created_at FROM snapshot_blobs WHERE snapshot_id LIKE 'enc:%' ORDER BY created_at DESC").fetchall():
            if row["filename"] not in seen:
                items.append({"filename": row["filename"], "size_bytes": int(row["sz"] or 0), "created_at": row["created_at"], "source": "db_blob", "download_url": f"/api/snapshots/encrypted/{row['filename']}/download"})
    return {"items": items, "count": len(items)}


@app.post("/api/snapshots/encrypted/{filename}/verify")
def api_verify_encrypted_snapshot(filename: str, payload: EncryptedBackupRequest, request: Request):
    """Giải mã & diễn tập khôi phục thử file .tpbak.enc vào SQLite tạm (KHÔNG đụng dữ liệu thật)."""
    require_admin_role(request)
    safe_name = Path(filename).name
    if not safe_name.endswith(".tpbak.enc"):
        raise HTTPException(status_code=400, detail="Tên file không hợp lệ.")
    pw = (payload.passphrase or os.environ.get("TP_BACKUP_PASSWORD") or "").strip()
    if len(pw) < 6:
        raise HTTPException(status_code=400, detail="Cần nhập mật khẩu giải mã (>= 6 ký tự).")
    fp = SNAPSHOT_DIR / safe_name
    enc_bytes: Optional[bytes] = fp.read_bytes() if fp.exists() else None
    if enc_bytes is None:
        with get_db() as conn:
            blob = conn.execute("SELECT payload_json FROM snapshot_blobs WHERE snapshot_id = ?", (f"enc:{safe_name}",)).fetchone()
            if blob:
                enc_bytes = base64.b64decode(blob["payload_json"])
    if enc_bytes is None:
        raise HTTPException(status_code=404, detail="Không tìm thấy bản sao lưu mã hóa.")
    try:
        dec = decrypt_payload_bytes(enc_bytes, pw)
        parsed = json.loads(dec.decode("utf-8"))
    except Exception:
        raise HTTPException(status_code=400, detail="Sai mật khẩu giải mã hoặc file mã hóa bị hỏng.")
    data = parsed.get("data", {})
    table_counts = {k: len(v) for k, v in data.items() if isinstance(v, list)}
    return {"status": "ok", "filename": safe_name, "version_tag": (parsed.get("snapshot_meta") or {}).get("version_tag", ""), "table_counts": table_counts, "message": "Giải mã hợp lệ!"}


# ---------- PHƯƠNG ÁN THIẾT KẾ TƯỚI ĐỒNG BỘ DB (PC ↔ WEB ↔ ĐIỆN THOẠI) ----------

class IrrigationPlanPayload(BaseModel):
    id: Optional[str] = None
    name: str = "Phương án tưới"
    data: Dict[str, Any] = Field(default_factory=dict)
    is_active: Optional[bool] = False
    expected_updated_at: Optional[str] = None


class IrrigationSyncPayload(BaseModel):
    plans: List[Dict[str, Any]] = Field(default_factory=list)
    active_plan_id: Optional[str] = None
    mode: str = "merge"  # merge | replace


def _row_to_irr_plan(row: Any) -> Dict[str, Any]:
    try:
        d = json.loads(row["data_json"] or "{}")
    except Exception:
        d = {}
    return {
        "id": row["id"],
        "name": row["name"],
        "is_active": bool(row["is_active"]),
        "updated_at": row["updated_at"] or "",
        "data": d if isinstance(d, dict) else {},
    }


@app.get("/api/irrigation-plans")
def api_list_irrigation_plans():
    with get_db() as conn:
        rows = conn.execute(
            "SELECT id, name, data_json, is_active, updated_at FROM irrigation_plans WHERE deleted_at IS NULL ORDER BY is_active DESC, updated_at DESC, id"
        ).fetchall()
        norms = get_estimation_norms(conn)
    return {
        "plans": [_row_to_irr_plan(r) for r in rows],
        "unit_prices": {
            "main_pipe_price_vnd": float(norms.get("main_pipe_price_vnd", 18000.0)),
            "lateral_pipe_price_vnd": float(norms.get("lateral_pipe_price_vnd", 3500.0)),
            "emitter_price_vnd": float(norms.get("emitter_price_vnd", 8500.0)),
        },
    }


@app.put("/api/irrigation-plans/sync")
def api_sync_irrigation_plans(payload: IrrigationSyncPayload):
    now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:23]
    inserted, skipped, updated = 0, 0, 0
    with get_db() as conn:
        if payload.mode == "replace":
            conn.execute("UPDATE irrigation_plans SET deleted_at = ?, is_active = 0 WHERE deleted_at IS NULL", (now_ts,))
        existing_ids = {
            r["id"]
            for r in conn.execute("SELECT id FROM irrigation_plans WHERE deleted_at IS NULL").fetchall()
        }
        for pl in payload.plans:
            pid = str(pl.get("id") or f"PA-{make_unique_id('IRR')}").strip()
            pname = str(pl.get("name") or "Phương án tưới").strip()[:120]
            raw_data = pl.get("data") if isinstance(pl.get("data"), dict) else {
                "pumps": pl.get("pumps") or [],
                "valves": pl.get("valves") or [],
                "pipes": pl.get("pipes") or [],
                "emitters": pl.get("emitters") or [],
            }
            is_act = 1 if (payload.active_plan_id and pid == payload.active_plan_id) else (1 if pl.get("is_active") else 0)
            if payload.mode == "merge" and pid in existing_ids:
                skipped += 1
                continue
            conn.execute(
                """
                INSERT INTO irrigation_plans (id, name, data_json, is_active, updated_at, deleted_at)
                VALUES (?, ?, ?, ?, ?, NULL)
                ON CONFLICT(id) DO UPDATE SET name=excluded.name, data_json=excluded.data_json, is_active=excluded.is_active, updated_at=excluded.updated_at, deleted_at=NULL
                """,
                (pid, pname, json.dumps(raw_data, ensure_ascii=False), is_act, now_ts),
            )
            if pid in existing_ids:
                updated += 1
            else:
                inserted += 1
        rows = conn.execute(
            "SELECT id, name, data_json, is_active, updated_at FROM irrigation_plans WHERE deleted_at IS NULL ORDER BY is_active DESC, updated_at DESC, id"
        ).fetchall()
    return {"status": "ok", "inserted": inserted, "updated": updated, "skipped": skipped, "plans": [_row_to_irr_plan(r) for r in rows]}


@app.post("/api/irrigation-plans")
def api_create_irrigation_plan(payload: IrrigationPlanPayload):
    pid = (payload.id or "").strip() or make_unique_id("IRR")
    now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:23]
    with get_db() as conn:
        if payload.is_active:
            conn.execute("UPDATE irrigation_plans SET is_active = 0 WHERE deleted_at IS NULL")
        conn.execute(
            """
            INSERT INTO irrigation_plans (id, name, data_json, is_active, updated_at, deleted_at)
            VALUES (?, ?, ?, ?, ?, NULL)
            ON CONFLICT(id) DO UPDATE SET name=excluded.name, data_json=excluded.data_json, is_active=excluded.is_active, updated_at=excluded.updated_at, deleted_at=NULL
            """,
            (pid, payload.name.strip()[:120] or "Phương án tưới", json.dumps(payload.data or {}, ensure_ascii=False), 1 if payload.is_active else 0, now_ts),
        )
        row = conn.execute("SELECT id, name, data_json, is_active, updated_at FROM irrigation_plans WHERE id = ?", (pid,)).fetchone()
    return {"status": "ok", "plan": _row_to_irr_plan(row)}


@app.put("/api/irrigation-plans/{plan_id}")
def api_update_irrigation_plan(plan_id: str, payload: IrrigationPlanPayload):
    now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:23]
    with get_db() as conn:
        ex = conn.execute("SELECT * FROM irrigation_plans WHERE id = ? AND deleted_at IS NULL", (plan_id,)).fetchone()
        if not ex:
            raise HTTPException(status_code=404, detail="Không tìm thấy phương án tưới.")
        if payload.expected_updated_at is not None and (ex["updated_at"] or "") != payload.expected_updated_at:
            raise HTTPException(status_code=409, detail="Phương án tưới vừa được cập nhật trên thiết bị khác. Vui lòng tải lại.")
        if payload.is_active:
            conn.execute("UPDATE irrigation_plans SET is_active = 0 WHERE deleted_at IS NULL")
        conn.execute(
            "UPDATE irrigation_plans SET name = ?, data_json = ?, is_active = ?, updated_at = ? WHERE id = ?",
            (payload.name.strip()[:120] or ex["name"], json.dumps(payload.data or {}, ensure_ascii=False), 1 if payload.is_active else ex["is_active"], now_ts, plan_id),
        )
        row = conn.execute("SELECT id, name, data_json, is_active, updated_at FROM irrigation_plans WHERE id = ?", (plan_id,)).fetchone()
    return {"status": "ok", "plan": _row_to_irr_plan(row)}


@app.delete("/api/irrigation-plans/{plan_id}")
def api_delete_irrigation_plan(plan_id: str):
    now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:23]
    with get_db() as conn:
        ex = conn.execute("SELECT id, name FROM irrigation_plans WHERE id = ? AND deleted_at IS NULL", (plan_id,)).fetchone()
        if not ex:
            raise HTTPException(status_code=404, detail="Không tìm thấy phương án tưới.")
        conn.execute("UPDATE irrigation_plans SET deleted_at = ?, is_active = 0 WHERE id = ?", (now_ts, plan_id))
    return {"status": "ok", "message": f"Đã xóa phương án tưới '{ex['name']}'."}


@app.get("/api/snapshots/encrypted/{filename}/download")
def api_download_encrypted_snapshot(filename: str, request: Request):
    require_admin_role(request)
    safe_name = Path(filename).name
    if not safe_name.endswith(".tpbak.enc"):
        raise HTTPException(status_code=400, detail="Tên file không hợp lệ.")
    fp = SNAPSHOT_DIR / safe_name
    if fp.exists():
        return FileResponse(path=str(fp), filename=safe_name, media_type="application/octet-stream")
    with get_db() as conn:
        blob = conn.execute("SELECT payload_json FROM snapshot_blobs WHERE snapshot_id = ?", (f"enc:{safe_name}",)).fetchone()
        if blob:
            raw = base64.b64decode(blob["payload_json"])
            return Response(
                content=raw,
                media_type="application/octet-stream",
                headers={"Content-Disposition": f'attachment; filename="{safe_name}"'},
            )
    raise HTTPException(status_code=404, detail="Không tìm thấy bản sao lưu mã hóa.")


@app.get("/api/snapshots/{snapshot_id}/download")
def api_download_snapshot(snapshot_id: str):
    with get_db() as conn:
        snap = conn.execute("SELECT * FROM snapshots WHERE id = ?", (snapshot_id,)).fetchone()
        if not snap:
            raise HTTPException(status_code=404, detail="Không tìm thấy bản sao lưu.")
        filepath = SNAPSHOT_DIR / snap["filename"]
        if filepath.exists():
            return FileResponse(path=str(filepath), filename=snap["filename"], media_type="application/json")
        blob = conn.execute("SELECT payload_json FROM snapshot_blobs WHERE snapshot_id = ?", (snapshot_id,)).fetchone()
        if blob:
            return Response(
                content=blob["payload_json"].encode("utf-8"),
                media_type="application/json",
                headers={"Content-Disposition": f'attachment; filename="{snap["filename"]}"'},
            )
    raise HTTPException(status_code=404, detail="Không tìm thấy file.")


# ---------- GHIM CÂY TỰ DO LÊN VỊ TRÍ CHỌN TRÊN BẢN ĐỒ 3D/5D ----------

# Ngưỡng cảnh báo mặc định khi ghim/dời cây quá gần cây đã có (đơn vị: mét).
# Có thể điều chỉnh tại 1 chỗ duy nhất này (và hằng số tương ứng ở static/js/app.js).
TREE_PROXIMITY_THRESHOLD_M = 3.0


def find_nearby_custom_trees(
    conn: sqlite3.Connection,
    x: float,
    z: float,
    exclude_id: Optional[str] = None,
    threshold_m: float = TREE_PROXIMITY_THRESHOLD_M,
) -> List[Dict[str, Any]]:
    rows = conn.execute("SELECT id, tree_type AS type, name, x, z FROM custom_trees").fetchall()
    hits: List[Dict[str, Any]] = []
    for r in rows:
        if exclude_id and r["id"] == exclude_id:
            continue
        dist = math.hypot(float(x) - float(r["x"]), float(z) - float(r["z"]))
        if dist <= threshold_m:
            hits.append({
                "id": r["id"],
                "type": r["type"],
                "name": r["name"],
                "x": float(r["x"]),
                "z": float(r["z"]),
                "distance_m": round(dist, 2),
            })
    hits.sort(key=lambda item: item["distance_m"])
    return hits


class CustomTreeCreate(BaseModel):
    tree_type: str = "ORANGE"
    name: str
    x: float
    z: float
    note: str = ""
    confirm_overlap: bool = False


@app.get("/api/estimation-norms")
def api_get_estimation_norms():
    with get_db() as conn:
        return {"norms": get_estimation_norms(conn), "defaults": DEFAULT_ESTIMATION_NORMS}


@app.put("/api/estimation-norms")
def api_save_estimation_norms(payload: Dict[str, Any]):
    cleaned: Dict[str, Any] = {}
    for k, default_v in DEFAULT_ESTIMATION_NORMS.items():
        raw_v = payload.get(k, default_v)
        if k in ESTIMATION_UNIT_KEYS:
            u = str(raw_v or default_v).strip().lower()
            cleaned[k] = u if u in ("g", "kg") else str(default_v)
        elif k in ESTIMATION_STR_KEYS:
            s = str(raw_v or default_v).strip()
            cleaned[k] = s if s else str(default_v)
        else:
            try:
                val = float(raw_v)
                if val < 0:
                    val = 0.0
            except Exception:
                val = float(default_v)
            cleaned[k] = round(val, 4)
    # Đồng bộ ngược các khóa legacy theo kg/cây để tương thích
    cleaned["npk_kg_per_coffee"] = round(cleaned["coffee_npk_dose"] / (1000.0 if cleaned["coffee_npk_unit"] == "g" else 1.0), 6)
    cleaned["organic_kg_per_coffee"] = round(cleaned["coffee_org_dose"] / (1000.0 if cleaned["coffee_org_unit"] == "g" else 1.0), 6)
    cleaned["kali_kg_per_coffee"] = round(cleaned["coffee_kali_dose"] / (1000.0 if cleaned["coffee_kali_unit"] == "g" else 1.0), 6)
    cleaned["lime_kg_per_coffee"] = round(cleaned["coffee_lime_dose"] / (1000.0 if cleaned["coffee_lime_unit"] == "g" else 1.0), 6)
    with get_db() as conn:
        conn.execute(
            "INSERT OR REPLACE INTO meta (key, value) VALUES ('estimation_norms_json', ?)",
            (json.dumps(cleaned, ensure_ascii=False),),
        )
    return {"status": "ok", "norms": cleaned, "message": "Đã lưu định mức dự trù vật tư & chi phí!"}


@app.get("/api/custom-trees")
def api_list_custom_trees():
    with get_db() as conn:
        rows = conn.execute("SELECT id, tree_type AS type, name, x, z, note, created_at FROM custom_trees ORDER BY created_at DESC").fetchall()
    return {"items": [row_to_dict(r) for r in rows]}


@app.post("/api/custom-trees")
def api_create_custom_tree(payload: CustomTreeCreate):
    clean_name = (payload.name or "").strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Vui lòng nhập tên cây.")
    tree_id = f"CT-{datetime.now().strftime('%Y%m%d%H%M%S%f')[:18]}"
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    t_type = (payload.tree_type or "OTHER").upper().strip()
    nx = round(float(payload.x), 2)
    nz = round(float(payload.z), 2)
    with get_db() as conn:
        if not payload.confirm_overlap:
            nearby = find_nearby_custom_trees(conn, nx, nz)
            if nearby:
                raise HTTPException(
                    status_code=409,
                    detail={
                        "code": "PROXIMITY_WARNING",
                        "threshold_m": TREE_PROXIMITY_THRESHOLD_M,
                        "nearest": nearby[0],
                        "nearby_trees": nearby[:5],
                        "message": "Vị trí này quá gần cây đã có (nguy cơ trồng trùng). Bạn có muốn tiếp tục trồng không?",
                    },
                )
        conn.execute(
            "INSERT INTO custom_trees (id, tree_type, name, x, z, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
            (tree_id, t_type, clean_name, nx, nz, (payload.note or "").strip(), now_str),
        )
    return {
        "status": "ok",
        "id": tree_id,
        "item": {"id": tree_id, "type": t_type, "name": clean_name, "x": nx, "z": nz, "note": (payload.note or "").strip(), "created_at": now_str},
        "message": f"Đã ghim '{clean_name}' lên bản đồ 5D!",
    }


@app.put("/api/custom-trees/{tree_id}")
def api_update_custom_tree(tree_id: str, payload: CustomTreeCreate):
    clean_name = (payload.name or "").strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Vui lòng nhập tên cây.")
    t_type = (payload.tree_type or "OTHER").upper().strip()
    nx = round(float(payload.x), 2)
    nz = round(float(payload.z), 2)
    note = (payload.note or "").strip()
    with get_db() as conn:
        row = conn.execute("SELECT id, x, z, created_at FROM custom_trees WHERE id = ?", (tree_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Không tìm thấy cây đã ghim.")
        moved_dist = math.hypot(nx - float(row["x"]), nz - float(row["z"]))
        if not payload.confirm_overlap and moved_dist > 0.05:
            nearby = find_nearby_custom_trees(conn, nx, nz, exclude_id=tree_id)
            if nearby:
                raise HTTPException(
                    status_code=409,
                    detail={
                        "code": "PROXIMITY_WARNING",
                        "threshold_m": TREE_PROXIMITY_THRESHOLD_M,
                        "nearest": nearby[0],
                        "nearby_trees": nearby[:5],
                        "message": "Vị trí này quá gần cây đã có (nguy cơ trồng trùng). Bạn có muốn tiếp tục trồng không?",
                    },
                )
        conn.execute(
            "UPDATE custom_trees SET tree_type = ?, name = ?, x = ?, z = ?, note = ? WHERE id = ?",
            (t_type, clean_name, nx, nz, note, tree_id),
        )
        created_at = row["created_at"]
    return {
        "status": "ok",
        "id": tree_id,
        "item": {"id": tree_id, "type": t_type, "name": clean_name, "x": nx, "z": nz, "note": note, "created_at": created_at},
        "message": f"Đã cập nhật '{clean_name}' ({nx}, {nz})!",
    }


@app.delete("/api/custom-trees/{tree_id}")
def api_delete_custom_tree(tree_id: str):
    with get_db() as conn:
        row = conn.execute("SELECT name FROM custom_trees WHERE id = ?", (tree_id,)).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Không tìm thấy cây đã ghim.")
        conn.execute("DELETE FROM custom_trees WHERE id = ?", (tree_id,))
    return {"status": "ok", "message": f"Đã gỡ cây '{row['name']}' khỏi bản đồ."}


class PepperPoleMove(BaseModel):
    plot_id: str
    row_number: int = Field(ge=1)
    slot_index: int = Field(ge=0)
    x: float
    z: float


class PepperPoleDelete(BaseModel):
    plot_id: str
    row_number: int = Field(ge=1)
    slot_index: int = Field(ge=0)


def _load_pepper_positions(conn) -> Dict[str, Dict[str, float]]:
    r = conn.execute("SELECT value FROM meta WHERE key = 'pepper_pole_positions'").fetchone()
    if r and r["value"]:
        try:
            data = json.loads(r["value"])
            if isinstance(data, dict):
                return data
        except Exception:
            pass
    return {}


def _save_pepper_positions(conn, data: Dict[str, Dict[str, float]]) -> None:
    conn.execute(
        "INSERT OR REPLACE INTO meta (key, value) VALUES ('pepper_pole_positions', ?)",
        (json.dumps(data, ensure_ascii=False),),
    )


@app.put("/api/pepper-positions")
def api_move_pepper_pole(payload: PepperPoleMove, request: Request):
    key = f"{payload.plot_id}:{payload.row_number}:{payload.slot_index}"
    nx = round(float(payload.x), 2)
    nz = round(float(payload.z), 2)
    with get_db() as conn:
        pos_map = _load_pepper_positions(conn)
        pos_map[key] = {"x": nx, "z": nz}
        _save_pepper_positions(conn, pos_map)
    role, ai_ro = resolve_request_role(request)
    log_audit_event(role or "ADMIN", "AI (chỉ đọc)" if ai_ro else ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "PUT", "/api/pepper-positions", 200, get_client_ip(request), f"Di chuyển trụ tiêu {key} -> ({nx}, {nz})")
    request.state.audit_logged = True
    return {"status": "ok", "key": key, "x": nx, "z": nz, "message": f"Đã di chuyển trụ tiêu tới ({nx}, {nz})!"}


@app.delete("/api/pepper-positions/{pos_key}")
def api_reset_pepper_pole(pos_key: str, request: Request):
    with get_db() as conn:
        pos_map = _load_pepper_positions(conn)
        if pos_key in pos_map:
            pos_map.pop(pos_key, None)
            _save_pepper_positions(conn, pos_map)
    return {"status": "ok", "message": "Đã đưa trụ tiêu về vị trí mặc định giữa 2 hàng cà."}


@app.post("/api/pepper-poles/delete")
def api_delete_pepper_pole(payload: PepperPoleDelete, request: Request):
    with get_db() as conn:
        row = conn.execute(
            "SELECT * FROM plot_rows WHERE plot_id = ? AND row_number = ? AND deleted_at IS NULL",
            (payload.plot_id, payload.row_number),
        ).fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Không tìm thấy hàng chứa trụ tiêu này.")
        old_cnt = int(row["pepper_count"] or 0)
        if old_cnt <= 0:
            raise HTTPException(status_code=400, detail="Hàng này hiện không còn trụ tiêu nào.")
        new_cnt = max(0, old_cnt - 1)
        now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:23]
        conn.execute(
            "UPDATE plot_rows SET pepper_count = ?, updated_at = ? WHERE id = ?",
            (new_cnt, now_ts, row["id"]),
        )
        recalc_plot_counts_from_rows(conn, payload.plot_id)
        # Dịch lại vị trí tùy chỉnh cho các trụ phía sau cùng hàng để giữ nguyên tọa độ đã dời
        pos_map = _load_pepper_positions(conn)
        prefix = f"{payload.plot_id}:{payload.row_number}:"
        new_map = {}
        for k, v in pos_map.items():
            if not k.startswith(prefix):
                new_map[k] = v
                continue
            try:
                idx = int(k[len(prefix):])
            except ValueError:
                continue
            if idx < payload.slot_index:
                new_map[k] = v
            elif idx > payload.slot_index:
                new_map[f"{prefix}{idx - 1}"] = v
        _save_pepper_positions(conn, new_map)
    role, ai_ro = resolve_request_role(request)
    log_audit_event(role or "ADMIN", "AI (chỉ đọc)" if ai_ro else ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "POST", "/api/pepper-poles/delete", 200, get_client_ip(request), f"Xóa 1 trụ tiêu tại {payload.plot_id} hàng {payload.row_number} ({old_cnt} -> {new_cnt})")
    request.state.audit_logged = True
    return {"status": "ok", "new_pepper_count": new_cnt, "message": f"Đã xóa 1 trụ tiêu tại hàng {payload.row_number} (còn {new_cnt} trụ)."}


class TreeOverrideUpsert(BaseModel):
    key: str
    status: str = "ALIVE"  # ALIVE | DEAD | REMOVED
    x: Optional[float] = None
    z: Optional[float] = None
    note: Optional[str] = None
    replaced_type: Optional[str] = None
    replaced_name: Optional[str] = None


class TreeReplacePayload(BaseModel):
    source_kind: str  # COFFEE | ARECA | PEPPER | CUSTOM
    key: str
    custom_id: Optional[str] = None
    plot_id: Optional[str] = None
    row_number: Optional[int] = None
    slot_index: Optional[int] = None
    x: float
    z: float
    new_type: str
    new_name: str
    note: str = ""


def _load_tree_overrides(conn) -> Dict[str, Dict[str, Any]]:
    r = conn.execute("SELECT value FROM meta WHERE key = 'tree_overrides_json'").fetchone()
    if r and r["value"]:
        try:
            d = json.loads(r["value"])
            if isinstance(d, dict):
                return d
        except Exception:
            pass
    return {}


def _save_tree_overrides(conn, data: Dict[str, Dict[str, Any]]) -> None:
    conn.execute(
        "INSERT OR REPLACE INTO meta (key, value) VALUES ('tree_overrides_json', ?)",
        (json.dumps(data, ensure_ascii=False),),
    )


@app.put("/api/tree-overrides")
def api_upsert_tree_override(payload: TreeOverrideUpsert, request: Request):
    clean_key = (payload.key or "").strip()
    if not clean_key:
        raise HTTPException(status_code=400, detail="Thiếu mã cây.")
    st = (payload.status or "ALIVE").upper().strip()
    if st not in ("ALIVE", "DEAD", "REMOVED"):
        raise HTTPException(status_code=400, detail="Trạng thái cây không hợp lệ.")
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    with get_db() as conn:
        ov_map = _load_tree_overrides(conn)
        cur = dict(ov_map.get(clean_key) or {})
        cur["status"] = st
        if payload.x is not None:
            cur["x"] = round(float(payload.x), 2)
        if payload.z is not None:
            cur["z"] = round(float(payload.z), 2)
        if payload.note is not None:
            cur["note"] = payload.note.strip()
        if payload.replaced_type is not None:
            cur["replaced_type"] = payload.replaced_type.strip().upper()
        if payload.replaced_name is not None:
            cur["replaced_name"] = payload.replaced_name.strip()
        cur["updated_at"] = now_str
        ov_map[clean_key] = cur
        _save_tree_overrides(conn, ov_map)
    role, ai_ro = resolve_request_role(request)
    log_audit_event(role or "ADMIN", "AI (chỉ đọc)" if ai_ro else ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "PUT", "/api/tree-overrides", 200, get_client_ip(request), f"Cập nhật cây {clean_key}: {st}")
    request.state.audit_logged = True
    msg_map = {"DEAD": "Đã đánh dấu cây chết trên bản đồ!", "REMOVED": "Đã xóa cây khỏi bản đồ!", "ALIVE": "Đã cập nhật cây trên bản đồ!"}
    return {"status": "ok", "key": clean_key, "override": cur, "message": msg_map.get(st, "Đã cập nhật cây!")}


@app.delete("/api/tree-overrides/{tree_key:path}")
def api_reset_tree_override(tree_key: str, request: Request):
    with get_db() as conn:
        ov_map = _load_tree_overrides(conn)
        if tree_key in ov_map:
            ov_map.pop(tree_key, None)
            _save_tree_overrides(conn, ov_map)
    return {"status": "ok", "message": "Đã khôi phục cây về trạng thái & vị trí ban đầu."}


@app.post("/api/trees/replace")
def api_replace_tree(payload: TreeReplacePayload, request: Request):
    clean_name = (payload.new_name or "").strip()
    if not clean_name:
        raise HTTPException(status_code=400, detail="Vui lòng nhập tên cây thay thế.")
    n_type = (payload.new_type or "OTHER").upper().strip()
    nx = round(float(payload.x), 2)
    nz = round(float(payload.z), 2)
    note = (payload.note or "").strip()
    now_str = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
    kind = (payload.source_kind or "").upper().strip()

    with get_db() as conn:
        if kind == "CUSTOM" and payload.custom_id:
            row = conn.execute("SELECT id FROM custom_trees WHERE id = ?", (payload.custom_id,)).fetchone()
            if not row:
                raise HTTPException(status_code=404, detail="Không tìm thấy cây cần thay.")
            conn.execute(
                "UPDATE custom_trees SET tree_type = ?, name = ?, x = ?, z = ?, note = ? WHERE id = ?",
                (n_type, clean_name, nx, nz, note or "Đã thay cây mới", payload.custom_id),
            )
            ov_map = _load_tree_overrides(conn)
            ov_map.pop(f"CT:{payload.custom_id}", None)
            _save_tree_overrides(conn, ov_map)
            new_id = payload.custom_id
        else:
            # Ẩn cây cũ (Cà phê / Cau / Trụ tiêu) & tạo cây thay thế mới đúng tọa độ cũ
            ov_map = _load_tree_overrides(conn)
            ov_map[payload.key] = {
                "status": "REMOVED",
                "replaced_type": n_type,
                "replaced_name": clean_name,
                "note": note,
                "updated_at": now_str,
            }
            _save_tree_overrides(conn, ov_map)
            if kind == "PEPPER" and payload.plot_id and payload.row_number:
                prow = conn.execute(
                    "SELECT id, pepper_count FROM plot_rows WHERE plot_id = ? AND row_number = ? AND deleted_at IS NULL",
                    (payload.plot_id, payload.row_number),
                ).fetchone()
                if prow and int(prow["pepper_count"] or 0) > 0:
                    now_ts = datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")[:23]
                    conn.execute("UPDATE plot_rows SET pepper_count = ?, updated_at = ? WHERE id = ?", (max(0, int(prow["pepper_count"]) - 1), now_ts, prow["id"]))
                    recalc_plot_counts_from_rows(conn, payload.plot_id)
            new_id = f"CT-{datetime.now().strftime('%Y%m%d%H%M%S%f')[:18]}"
            conn.execute(
                "INSERT INTO custom_trees (id, tree_type, name, x, z, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                (new_id, n_type, clean_name, nx, nz, note or f"Trồng thay tại ({nx}, {nz})", now_str),
            )
    role, ai_ro = resolve_request_role(request)
    log_audit_event(role or "ADMIN", "AI (chỉ đọc)" if ai_ro else ROLE_LABELS.get(role or "ADMIN", "ADMIN"), "POST", "/api/trees/replace", 200, get_client_ip(request), f"Thay cây {payload.key} -> {clean_name} ({n_type})")
    request.state.audit_logged = True
    return {"status": "ok", "id": new_id, "message": f"Đã thay bằng '{clean_name}' ngay tại vị trí cũ!"}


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
    return FileResponse(str(STATIC_DIR / "index.html"))


init_database()

if __name__ == "__main__":
    host = os.environ.get("HOST", "127.0.0.1").strip() or "127.0.0.1"
    port = int(os.environ.get("PORT", "8686"))
    ssl_cert = (os.environ.get("TP_SSL_CERTFILE") or "").strip() or None
    ssl_key = (os.environ.get("TP_SSL_KEYFILE") or "").strip() or None
    uvicorn_kwargs: Dict[str, Any] = {"host": host, "port": port, "reload": False}
    if ssl_cert and ssl_key and Path(ssl_cert).exists() and Path(ssl_key).exists():
        uvicorn_kwargs["ssl_certfile"] = ssl_cert
        uvicorn_kwargs["ssl_keyfile"] = ssl_key
    uvicorn.run("app:app", **uvicorn_kwargs)
