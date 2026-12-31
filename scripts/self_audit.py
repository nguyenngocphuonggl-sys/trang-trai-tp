# -*- coding: utf-8 -*-
"""
AI Self-Audit & Scoring Engine — Trang trại T&P (v6.7.0)
Chu trình: Kiểm thử -> Chấm điểm (0-100 theo 5 tiêu chí) -> Chỉ rõ vị trí lỗi -> Kiểm thử lại.
Chạy: python scripts/self_audit.py [--json] [--base-url http://127.0.0.1:8686]
"""

from __future__ import annotations

import argparse
import json
import py_compile
import re
import sqlite3
import urllib.request
import zipfile
from collections import Counter
from pathlib import Path
from typing import Any, Dict, List

ROOT = Path(__file__).resolve().parent.parent
DB_PATH = ROOT / "data" / "farm_management.db"


def run_audit(base_url: str) -> Dict[str, Any]:
    categories: List[Dict[str, Any]] = []
    all_findings: List[Dict[str, Any]] = []

    def add_cat(name: str, max_score: int, checks: List[Dict[str, Any]]):
        earned = sum(c["points"] for c in checks if c["ok"])
        total_pts = sum(c["points"] for c in checks)
        score = round((earned / total_pts) * max_score, 1) if total_pts else max_score
        for c in checks:
            if not c["ok"]:
                all_findings.append({"category": name, "location": c.get("location", ""), "issue": c["label"]})
        categories.append({"name": name, "score": score, "max_score": max_score, "checks": checks})

    # 1. Mã nguồn & Cú pháp (20đ)
    c1: List[Dict[str, Any]] = []
    py_ok = True
    py_err = ""
    for pf in ("app.py", "seed_data.py", "mcp_farm_server.py"):
        fp = ROOT / pf
        if fp.exists():
            try:
                py_compile.compile(str(fp), doraise=True)
            except Exception as exc:
                py_ok = False
                py_err = f"{pf}: {exc}"
    c1.append({"label": f"Cú pháp Python hợp lệ{' (' + py_err + ')' if py_err else ''}", "points": 5, "ok": py_ok, "location": "app.py / mcp_farm_server.py"})

    skip_dirs = {".git", "__pycache__", "exports", "snapshots", "vendor", "data"}
    hard_pat = re.compile(r"([A-Za-z]:\\(?![\s\"'])|Python3\d{1,2}|Quan ly vuon ca phe)", re.I)
    hard_hits: List[str] = []
    for p in ROOT.rglob("*"):
        if not p.is_file() or p.suffix.lower() not in {".py", ".js", ".css", ".html", ".ps1", ".bat"}:
            continue
        if any(part in skip_dirs for part in p.relative_to(ROOT).parts):
            continue
        if p.name == "self_audit.py":
            continue
        for i, ln in enumerate(p.read_text(encoding="utf-8", errors="ignore").splitlines(), 1):
            if hard_pat.search(ln):
                hard_hits.append(f"{p.relative_to(ROOT)}:{i}")
    c1.append({"label": f"Không có đường dẫn cứng ({len(hard_hits)} chỗ)", "points": 5, "ok": len(hard_hits) == 0, "location": ", ".join(hard_hits[:3])})

    html_txt = (ROOT / "static" / "index.html").read_text(encoding="utf-8")
    ids = re.findall(r'\bid="([^"]+)"', html_txt)
    dups = [k for k, v in Counter(ids).items() if v > 1]
    c1.append({"label": f"Không trùng HTML ID ({len(dups)} trùng)", "points": 5, "ok": len(dups) == 0, "location": "static/index.html"})

    refs = re.findall(r'(?:src|href)="(/static/[^"?#]+)', html_txt)
    missing = [r for r in refs if not (ROOT / r.lstrip("/")).exists()]
    c1.append({"label": f"Đủ static assets ({len(missing)} thiếu)", "points": 5, "ok": len(missing) == 0, "location": ", ".join(missing[:3])})
    add_cat("1. Mã nguồn & Cú pháp", 20, c1)

    # 2. CSDL & Toàn vẹn dữ liệu (20đ)
    c2: List[Dict[str, Any]] = []
    if DB_PATH.exists():
        conn = sqlite3.connect(f"file:{DB_PATH.as_posix()}?mode=ro", uri=True)
        integ = conn.execute("PRAGMA integrity_check").fetchone()[0]
        fks = conn.execute("PRAGMA foreign_key_check").fetchall()
        tables = {r[0] for r in conn.execute("SELECT name FROM sqlite_master WHERE type='table'").fetchall()}
        has_audit = "audit_log" in tables
        plots_n = conn.execute("SELECT COUNT(*) FROM plots").fetchone()[0] if "plots" in tables else 0
        conn.close()
        c2.append({"label": f"SQLite integrity_check = {integ}", "points": 8, "ok": integ == "ok", "location": "data/farm_management.db"})
        c2.append({"label": f"Khóa ngoại hợp lệ ({len(fks)} lỗi)", "points": 4, "ok": len(fks) == 0, "location": "data/farm_management.db"})
        c2.append({"label": "Có bảng nhật ký thao tác audit_log", "points": 4, "ok": has_audit, "location": "app.py -> init_database()"})
        c2.append({"label": f"Dữ liệu khu đất hợp lệ ({plots_n} khu)", "points": 4, "ok": plots_n >= 1, "location": "plots"})
    else:
        c2.append({"label": "Tồn tại data/farm_management.db", "points": 20, "ok": False, "location": "data/farm_management.db"})
    add_cat("2. CSDL & Toàn vẹn", 20, c2)

    # 3. API & Nghiệp vụ Live (20đ)
    c3: List[Dict[str, Any]] = []
    for ep, label, pts in [
        ("/api/health", "GET /api/health trả 200 OK", 4),
        ("/api/auth/status", "GET /api/auth/status trả 200 OK", 4),
        ("/api/security/status", "GET /api/security/status trả 200 OK", 4),
        ("/api/audit-logs?limit=5", "GET /api/audit-logs trả 200 OK", 4),
        ("/api/bootstrap?season=2027&month=ALL", "GET /api/bootstrap (2027) trả 200 OK", 4),
    ]:
        ok = False
        try:
            with urllib.request.urlopen(f"{base_url}{ep}", timeout=12) as r:
                ok = r.status == 200
        except Exception:
            ok = False
        c3.append({"label": label, "points": pts, "ok": ok, "location": ep})
    add_cat("3. API & Nghiệp vụ Live", 20, c3)

    # 4. Bảo mật, RBAC & AI Read-Only (20đ)
    c4: List[Dict[str, Any]] = []
    app_txt = (ROOT / "app.py").read_text(encoding="utf-8")
    gitignore_txt = (ROOT / ".gitignore").read_text(encoding="utf-8") if (ROOT / ".gitignore").exists() else ""
    c4.append({"label": "Không mở CORS allow_origins=['*']", "points": 4, "ok": 'allow_origins=["*"]' not in app_txt, "location": "app.py"})
    c4.append({"label": "Chặn ghi/xóa ở chế độ AI chỉ đọc (X-TP-AI-Mode)", "points": 4, "ok": "X-TP-AI-Mode" in app_txt, "location": "app.py -> pin_auth_middleware"})
    c4.append({"label": "Hỗ trợ RBAC 3 vai trò (ADMIN/EDITOR/VIEWER)", "points": 4, "ok": all(r in app_txt for r in ('"ADMIN"', '"EDITOR"', '"VIEWER"')), "location": "app.py"})
    c4.append({"label": "Có mã hóa sao lưu Fernet + PBKDF2", "points": 4, "ok": "encrypt_payload_bytes" in app_txt and "TP_BACKUP_PASSWORD" in app_txt, "location": "app.py"})
    c4.append({"label": "Chống dò mã PIN (rate limit 429) & cookie Secure proxy HTTPS", "points": 4, "ok": ("check_pin_rate_limit" in app_txt and "X-Forwarded-Proto" in app_txt), "location": "app.py"})
    c4.append({"label": "Khóa kỳ (closed_periods) & Xóa mềm (deleted_at) + before_json", "points": 4, "ok": all(k in app_txt for k in ("closed_periods", "deleted_at", "before_json")), "location": "app.py"})
    gi_ok = all(tok in gitignore_txt for tok in ("security.json", ".env", "*.enc", "*.key"))
    c4.append({"label": ".gitignore chặn security.json / .env / *.key / *.enc", "points": 4, "ok": gi_ok, "location": ".gitignore"})
    add_cat("4. Bảo mật & Phân quyền", 20, c4)

    # 5. Phiên bản, MCP, Tests & Sao lưu (20đ)
    c5: List[Dict[str, Any]] = []
    c5.append({"label": "Có MCP Server riêng chỉ đọc (mcp_farm_server.py)", "points": 3, "ok": (ROOT / "mcp_farm_server.py").exists(), "location": "mcp_farm_server.py"})
    agents_txt = (ROOT / "AGENTS.md").read_text(encoding="utf-8") if (ROOT / "AGENTS.md").exists() else ""
    c5.append({"label": "AGENTS.md quy định dùng cả MCP Server + MCP Web", "points": 3, "ok": ("tp-farm-mcp" in agents_txt and "kd_web_" in agents_txt), "location": "AGENTS.md"})
    c5.append({"label": "Có bộ kiểm thử tự động tests/test_core.py (DB tạm)", "points": 3, "ok": (ROOT / "tests" / "test_core.py").exists(), "location": "tests/test_core.py"})
    zips = sorted((ROOT / "exports").glob("TrangTraiTP_Portable_*.zip"))
    zip_ok = False
    if zips:
        with zipfile.ZipFile(zips[-1]) as zf:
            znames = set(zf.namelist())
            has_core = any(n.endswith("/accounting_engine.py") for n in znames) and any(n.endswith("/demo_overlay.js") for n in znames)
            no_secrets = not any(n.lower().endswith((".env", ".enc", ".key", ".pem", "/security.json")) for n in znames)
            zip_ok = (zf.testzip() is None) and has_core and no_secrets
    c5.append({"label": f"Gói ZIP di động đủ file & sạch secret ({len(zips)} file)", "points": 3, "ok": zip_ok, "location": "exports/"})
    # Siết chặt kiểm tra độ khớp bảng backup/restore/drill + WAL + đồng bộ phiên bản
    drill_txt = (ROOT / "scripts" / "backup_and_restore_drill.py").read_text(encoding="utf-8") if (ROOT / "scripts" / "backup_and_restore_drill.py").exists() else ""
    req_tbls = ("material_purchases", "material_issues", "asset_events", "irrigation_plans", "closed_periods", "tree_overrides")
    tbl_ok = all(t in app_txt and t in drill_txt for t in req_tbls)
    c5.append({"label": "Backup/Restore/Drill phủ đủ bảng mới (kho/tài sản/tưới/khóa kỳ)", "points": 3, "ok": tbl_ok, "location": "app.py / backup_and_restore_drill.py"})
    wal_ok = "PRAGMA journal_mode = WAL" in app_txt and "PRAGMA busy_timeout = 5000" in app_txt
    c5.append({"label": "SQLite bật WAL + busy_timeout=5000", "points": 2, "ok": wal_ok, "location": "app.py -> get_db()"})
    m_app_v = re.search(r'APP_VERSION\s*=\s*"([^"]+)"', app_txt)
    m_idx_v = re.search(r'sidebar-version-label">v([^<]+)<', html_txt)
    m_ps_v = re.search(r'\?v=([^"\s]+)', (ROOT / "launch_app.ps1").read_text(encoding="utf-8", errors="ignore")) if (ROOT / "launch_app.ps1").exists() else None
    app_v = m_app_v.group(1) if m_app_v else ""
    ver_sync = bool(app_v and m_idx_v and m_idx_v.group(1) == app_v and m_ps_v and m_ps_v.group(1) == app_v.replace(".", ""))
    c5.append({"label": f"Đồng bộ phiên bản (app/index/launch_app = {app_v})", "points": 3, "ok": ver_sync, "location": "app.py / index.html / launch_app.ps1"})
    add_cat("5. Phiên bản, MCP & Sao lưu", 20, c5)

    total_score = round(sum(c["score"] for c in categories), 1)
    grade = "XUẤT SẮC" if total_score >= 95 else ("TỐT" if total_score >= 85 else ("ĐẠT" if total_score >= 70 else "CẦN SỬA"))
    return {"total_score": total_score, "max_score": 100, "grade": grade, "categories": categories, "findings": all_findings}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--json", action="store_true")
    parser.add_argument("--base-url", default="http://127.0.0.1:8686")
    args = parser.parse_args()
    res = run_audit(args.base_url)
    if args.json:
        print(json.dumps(res, ensure_ascii=False, indent=2))
        return
    print(f"\n=== TỰ KIỂM TRA & CHẤM ĐIỂM HỆ THỐNG TRANG TRẠI T&P: {res['total_score']}/100 ({res['grade']}) ===")
    for cat in res["categories"]:
        print(f"\n[{cat['name']}] {cat['score']}/{cat['max_score']}")
        for chk in cat["checks"]:
            mark = "OK" if chk["ok"] else "LOI"
            print(f"  [{mark}] ({chk['points']}d) {chk['label']}" + ("" if chk["ok"] else f" -> {chk['location']}"))
    if res["findings"]:
        print(f"\nCan sua {len(res['findings'])} muc:")
        for f in res["findings"]:
            print(f"  - [{f['category']}] {f['issue']} ({f['location']})")


if __name__ == "__main__":
    main()
