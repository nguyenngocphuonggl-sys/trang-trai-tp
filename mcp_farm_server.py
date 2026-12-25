# -*- coding: utf-8 -*-
"""
MCP Server Riêng Cho Dự Án Trang Trại T&P (READ-ONLY BY DEFAULT).
Tuân thủ quy tắc AI Governance:
- AI chỉ ĐỌC cấu trúc, mã nguồn, CSDL SQLite (mode=ro), nhật ký lỗi & audit log.
- KHÔNG cung cấp bất kỳ tool ghi/sửa/xóa nào — mọi thao tác thay đổi phải do người dùng duyệt.
- Chặn đọc các file nhạy cảm: security.json, .env, *.key, *.pem, *.enc.
"""

from __future__ import annotations

import json
import re
import sqlite3
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, List

try:
    from mcp.server.mcpserver import MCPServer as FastMCP
except ImportError:
    from mcp.server.fastmcp import FastMCP

BASE_DIR = Path(__file__).resolve().parent
DB_PATH = BASE_DIR / "data" / "farm_management.db"
AGENTS_PATH = BASE_DIR / "AGENTS.md"
CHANGELOG_PATH = BASE_DIR / "CHANGELOG.md"

SKIP_DIRS = {".git", "__pycache__", "exports", "node_modules", ".venv", "venv"}
BLOCKED_NAMES = {"security.json", ".env"}
BLOCKED_EXTS = {".key", ".pem", ".enc", ".db", ".sqlite", ".lnk"}
TEXT_EXTS = {".py", ".js", ".css", ".html", ".md", ".bat", ".ps1", ".json", ".txt", ".example"}

mcp = FastMCP("tp-farm-mcp")


def _is_safe_path(target: Path) -> bool:
    try:
        resolved = target.resolve()
        resolved.relative_to(BASE_DIR.resolve())
    except Exception:
        return False
    if resolved.name.lower() in BLOCKED_NAMES:
        return False
    if resolved.suffix.lower() in BLOCKED_EXTS:
        return False
    return True


def _open_db_ro() -> sqlite3.Connection:
    uri = f"file:{DB_PATH.as_posix()}?mode=ro"
    conn = sqlite3.connect(uri, uri=True)
    conn.row_factory = sqlite3.Row
    return conn


@mcp.tool()
def tp_project_map() -> Dict[str, Any]:
    """Đọc bản đồ cấu trúc thư mục & kích thước các file mã nguồn chính của Trang trại T&P (chỉ đọc)."""
    files: List[Dict[str, Any]] = []
    for p in sorted(BASE_DIR.rglob("*")):
        if not p.is_file():
            continue
        rel = p.relative_to(BASE_DIR)
        if any(part in SKIP_DIRS for part in rel.parts):
            continue
        if p.name.lower() in BLOCKED_NAMES or p.suffix.lower() in {".key", ".pem", ".enc"}:
            continue
        files.append({
            "path": str(rel).replace("\\", "/"),
            "size_kb": round(p.stat().st_size / 1024, 2),
        })
    return {"root": str(BASE_DIR), "mode": "READ_ONLY", "file_count": len(files), "files": files}


@mcp.tool()
def tp_search_code(query: str, max_hits: int = 40) -> Dict[str, Any]:
    """Tìm kiếm chuỗi / regex trong mã nguồn dự án (chỉ đọc, bỏ qua secret & vendor)."""
    if not query.strip():
        return {"hits": [], "count": 0}
    hits: List[Dict[str, Any]] = []
    try:
        pat = re.compile(query, re.I)
    except re.error:
        pat = re.compile(re.escape(query), re.I)
    for p in sorted(BASE_DIR.rglob("*")):
        if not p.is_file() or p.suffix.lower() not in TEXT_EXTS:
            continue
        rel = p.relative_to(BASE_DIR)
        if any(part in SKIP_DIRS or part in {"vendor", "snapshots", "data"} for part in rel.parts):
            continue
        if not _is_safe_path(p):
            continue
        try:
            for idx, ln in enumerate(p.read_text(encoding="utf-8", errors="ignore").splitlines(), 1):
                if pat.search(ln):
                    hits.append({"file": str(rel).replace("\\", "/"), "line": idx, "text": ln.strip()[:160]})
                    if len(hits) >= max_hits:
                        return {"query": query, "count": len(hits), "truncated": True, "hits": hits}
        except Exception:
            continue
    return {"query": query, "count": len(hits), "truncated": False, "hits": hits}


@mcp.tool()
def tp_read_file(rel_path: str, start_line: int = 1, end_line: int = 200) -> Dict[str, Any]:
    """Đọc nội dung 1 file trong dự án (chỉ đọc, chặn file bảo mật)."""
    target = BASE_DIR / rel_path
    if not _is_safe_path(target) or not target.exists() or not target.is_file():
        return {"error": "File không tồn tại hoặc bị chặn vì lý do bảo mật."}
    lines = target.read_text(encoding="utf-8", errors="replace").splitlines()
    s = max(1, start_line)
    e = min(len(lines), max(s, end_line))
    return {
        "file": rel_path.replace("\\", "/"),
        "total_lines": len(lines),
        "range": [s, e],
        "content": "\n".join(f"{i}: {lines[i - 1]}" for i in range(s, e + 1)),
    }


@mcp.tool()
def tp_inspect_db(sql_select: str = "") -> Dict[str, Any]:
    """Kiểm tra SQLite chỉ đọc (mode=ro): integrity check, số dòng các bảng, hoặc chạy 1 lệnh SELECT."""
    if not DB_PATH.exists():
        return {"error": "Không tìm thấy data/farm_management.db"}
    conn = _open_db_ro()
    try:
        integrity = conn.execute("PRAGMA integrity_check").fetchone()[0]
        tables = [r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name").fetchall()]
        counts = {t: conn.execute(f"SELECT COUNT(*) FROM {t}").fetchone()[0] for t in tables}
        out: Dict[str, Any] = {"mode": "READ_ONLY", "db_source": "local_sqlite_file", "integrity": integrity, "counts": counts}
        env_file = BASE_DIR / ".env"
        if env_file.exists():
            try:
                env_txt = env_file.read_text(encoding="utf-8", errors="ignore")
                if any(ln.strip().startswith("TURSO_DATABASE_URL=") and len(ln.split("=", 1)[1].strip()) > 5 for ln in env_txt.splitlines()):
                    out["warning"] = (
                        "CẢNH BÁO (LOCAL_STALE): .env đang kết nối Turso Cloud! "
                        "File data/farm_management.db trên máy có thể cũ hơn dữ liệu Cloud thật. "
                        "Hãy kiểm tra dữ liệu live qua kd-web-mcp (http://127.0.0.1:8686/api/bootstrap) "
                        "hoặc chạy 'python scripts/sync_db_to_turso.py --pull' để tải bản sao lưu mới."
                    )
            except Exception:
                pass
        if sql_select.strip():
            clean = sql_select.strip().rstrip(";")
            if not re.match(r"^(SELECT|WITH|PRAGMA)\b", clean, re.I) or re.search(r"\b(INSERT|UPDATE|DELETE|DROP|ALTER|CREATE|REPLACE|ATTACH|VACUUM)\b", clean, re.I):
                return {"error": "Chế độ AI chỉ đọc: chỉ cho phép câu lệnh SELECT / WITH / PRAGMA."}
            rows = [dict(r) for r in conn.execute(clean).fetchmany(100)]
            out["query_rows"] = rows
        return out
    finally:
        conn.close()


@mcp.tool()
def tp_read_error_log(last_n: int = 15) -> Dict[str, Any]:
    """Đọc các dòng nhật ký lỗi chống tái phạm mới nhất trong AGENTS.md."""
    if not AGENTS_PATH.exists():
        return {"entries": []}
    lines = [ln.strip() for ln in AGENTS_PATH.read_text(encoding="utf-8", errors="ignore").splitlines() if ln.strip().startswith("- `[")]
    return {"total": len(lines), "latest": lines[-max(1, min(50, last_n)):]}


@mcp.tool()
def tp_list_audit_log(limit: int = 30) -> Dict[str, Any]:
    """Đọc nhật ký thao tác hệ thống (audit_log) từ SQLite chỉ đọc."""
    if not DB_PATH.exists():
        return {"items": []}
    conn = _open_db_ro()
    try:
        exists = conn.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name='audit_log'").fetchone()
        if not exists:
            return {"items": []}
        rows = [dict(r) for r in conn.execute("SELECT * FROM audit_log ORDER BY id DESC LIMIT ?", (max(1, min(200, limit)),)).fetchall()]
        return {"count": len(rows), "items": rows}
    finally:
        conn.close()


@mcp.tool()
def tp_run_self_audit(base_url: str = "http://127.0.0.1:8686") -> Dict[str, Any]:
    """Chạy kịch bản tự kiểm thử & chấm điểm 5 tiêu chí (0-100) cho dự án."""
    script = BASE_DIR / "scripts" / "self_audit.py"
    if not script.exists():
        return {"error": "Thiếu scripts/self_audit.py"}
    proc = subprocess.run([sys.executable, str(script), "--json", "--base-url", base_url], capture_output=True, text=True, timeout=30)
    try:
        return json.loads(proc.stdout)
    except Exception:
        return {"exit_code": proc.returncode, "stdout": proc.stdout[:1000], "stderr": proc.stderr[:1000]}


if __name__ == "__main__":
    mcp.run()
