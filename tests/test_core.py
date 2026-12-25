# -*- coding: utf-8 -*-
"""
Bộ kiểm thử tự động cho Trang trại T&P v6.9.0 — CHẠY 100% TRÊN SQLITE TẠM!
TUYỆT ĐỐI KHÔNG chạm vào Turso Cloud hay data/farm_management.db thật.
Chạy: python -m unittest tests/test_core.py -v
"""

from __future__ import annotations

import json
import os
import shutil
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT))

# Ép chế độ local SQLite tạm TRƯỚC KHI import app (ngăn chạm Turso Cloud!)
_TMP_DIR = tempfile.TemporaryDirectory()
os.environ["TURSO_DATABASE_URL"] = ""
os.environ["TURSO_AUTH_TOKEN"] = ""
os.environ["APP_PIN"] = "202768"
os.environ["APP_EDITOR_PIN"] = "111222"
os.environ["APP_VIEWER_PIN"] = "333444"
os.environ["APP_SECRET"] = "test-secret-only-not-production"

from fastapi.testclient import TestClient

import app as farm_app
import turso_db

# Trỏ toàn bộ đường dẫn dữ liệu sang thư mục tạm cách ly
farm_app.USE_TURSO = False
farm_app.TURSO_DATABASE_URL = ""
farm_app.TURSO_AUTH_TOKEN = ""
farm_app.DB_PATH = Path(_TMP_DIR.name) / "test_farm.db"
farm_app.SNAPSHOT_DIR = Path(_TMP_DIR.name) / "snapshots"
farm_app.SNAPSHOT_DIR.mkdir(parents=True, exist_ok=True)
farm_app.SECURITY_CONFIG_PATH = Path(_TMP_DIR.name) / "nonexistent_security.json"
farm_app.CHANGELOG_PATH = Path(_TMP_DIR.name) / "CHANGELOG.md"
farm_app.CHANGELOG_PATH.write_text("# CHANGELOG\n<!-- SNAPSHOT_HISTORY_START -->\n", encoding="utf-8")
farm_app.init_database()


def tearDownModule():
    _TMP_DIR.cleanup()


class TestFarmSecurityAndIntegrity(unittest.TestCase):
    def setUp(self):
        farm_app._pin_failures.clear()
        farm_app._pin_locked_until.clear()
        self.client = TestClient(farm_app.app)

    def _login(self, pin: str, headers: dict | None = None):
        return self.client.post("/api/auth/login", json={"pin": pin}, headers=headers or {})

    def test_01_rate_limit_brute_force(self):
        hdrs = {"X-Forwarded-For": "203.0.113.10"}
        for i in range(4):
            r = self._login("000000", hdrs)
            self.assertEqual(r.status_code, 401, f"Attempt {i+1}")
        r5 = self._login("000000", hdrs)
        self.assertEqual(r5.status_code, 429)
        self.assertIn("Retry-After", r5.headers)
        # Thử tiếp bằng PIN đúng khi đang bị khóa -> vẫn phải 429!
        r6 = self._login("202768", hdrs)
        self.assertEqual(r6.status_code, 429)

    def test_02_proxy_https_sets_secure_cookie_and_hsts(self):
        hdrs = {"X-Forwarded-Proto": "https", "X-Forwarded-For": "203.0.113.20"}
        st = self.client.get("/api/auth/status", headers=hdrs)
        self.assertTrue(st.json()["tls_enabled"])
        self.assertIn("strict-transport-security", {k.lower() for k in st.headers.keys()})
        r = self._login("202768", hdrs)
        self.assertEqual(r.status_code, 200)
        set_cookie = r.headers.get("set-cookie", "").lower()
        self.assertIn("httponly", set_cookie)
        self.assertIn("secure", set_cookie)

    def test_03_rbac_blocks_audit_and_security_for_non_admin(self):
        # VIEWER
        self.assertEqual(self._login("333444", {"X-Forwarded-For": "203.0.113.31"}).status_code, 200)
        self.assertEqual(self.client.get("/api/audit-logs").status_code, 403)
        self.assertEqual(self.client.get("/api/security/status").status_code, 403)
        # EDITOR
        self.assertEqual(self._login("111222", {"X-Forwarded-For": "203.0.113.32"}).status_code, 200)
        self.assertEqual(self.client.get("/api/audit-logs").status_code, 403)
        self.assertEqual(self.client.get("/api/security/status").status_code, 403)
        self.assertEqual(self.client.post("/api/closed-periods", json={"period_key": "2027"}).status_code, 403)
        # AI Read-Only header even with ADMIN login
        self.assertEqual(self._login("202768", {"X-Forwarded-For": "203.0.113.33"}).status_code, 200)
        r_ai = self.client.post("/api/expenses", json={
            "season": "2027", "expense_date": "2027-05-01", "target_scope": "COFFEE",
            "category": "FERTILIZER", "item_name": "AI blocked", "quantity": 1, "unit": "kg", "unit_price_vnd": 1000,
        }, headers={"X-TP-AI-Mode": "read-only"})
        self.assertEqual(r_ai.status_code, 403)

    def test_04_bootstrap_excludes_docs_and_docs_endpoint_works(self):
        self._login("202768", {"X-Forwarded-For": "203.0.113.40"})
        bs = self.client.get("/api/bootstrap?season=2027&month=ALL").json()
        self.assertEqual(bs["changelog_md"], "")
        self.assertEqual(bs["agents_md"], "")
        self.assertEqual(bs["version"], farm_app.APP_VERSION)
        docs = self.client.get("/api/docs").json()
        self.assertIn("CHANGELOG", docs["changelog_md"])
        self.assertIn("AGENTS", docs["agents_md"])

    def test_05_soft_delete_audit_before_json_and_restore_from_trash(self):
        self._login("202768", {"X-Forwarded-For": "203.0.113.50"})
        c = self.client.post("/api/expenses", json={
            "season": "2027", "expense_date": "2027-06-15", "target_scope": "COFFEE",
            "category": "FERTILIZER", "item_name": "Phân test xóa mềm", "quantity": 10,
            "unit": "kg", "price_unit": "kg", "unit_price_vnd": 15000,
        })
        self.assertEqual(c.status_code, 200)
        eid = c.json()["id"]
        # Soft delete
        d = self.client.delete(f"/api/expenses/{eid}")
        self.assertEqual(d.status_code, 200)
        # Active list no longer shows it
        bs = self.client.get("/api/bootstrap?season=2027&month=ALL").json()
        self.assertFalse(any(x["id"] == eid for x in bs["expenses"]))
        # Trash shows it
        tr = self.client.get("/api/trash").json()
        self.assertTrue(any(x["id"] == eid and x["entity"] == "expenses" for x in tr["items"]))
        # Audit log captured before_json
        logs = self.client.get("/api/audit-logs?limit=10").json()["items"]
        del_log = next(x for x in logs if x["method"] == "DELETE" and eid in x["path"])
        self.assertIn("Phân test xóa mềm", del_log["before_json"])
        # Restore from trash
        rr = self.client.post(f"/api/trash/expenses/{eid}/restore")
        self.assertEqual(rr.status_code, 200)
        bs2 = self.client.get("/api/bootstrap?season=2027&month=ALL").json()
        self.assertTrue(any(x["id"] == eid for x in bs2["expenses"]))
        # Cleanup permanent delete
        self.client.delete(f"/api/expenses/{eid}")
        self.assertEqual(self.client.delete(f"/api/trash/expenses/{eid}").status_code, 200)

    def test_06_period_locking_and_auto_pre_restore_backup(self):
        self._login("202768", {"X-Forwarded-For": "203.0.113.60"})
        lk = self.client.post("/api/closed-periods", json={"period_key": "2027-01", "reason": "Chốt sổ tháng 1"})
        self.assertEqual(lk.status_code, 200)
        blocked = self.client.post("/api/expenses", json={
            "season": "2027", "expense_date": "2027-01-10", "target_scope": "COFFEE",
            "category": "FERTILIZER", "item_name": "Bị chặn khóa kỳ", "quantity": 1, "unit": "kg", "unit_price_vnd": 1000,
        })
        self.assertEqual(blocked.status_code, 423)
        self.assertEqual(self.client.delete("/api/closed-periods/2027-01").status_code, 200)
        # Restore triggers pre_restore snapshot automatically
        snaps_before = self.client.get("/api/bootstrap?season=2027").json()["snapshots"]
        target_snap = snaps_before[0]["id"]
        rr = self.client.post(f"/api/snapshots/{target_snap}/restore")
        self.assertEqual(rr.status_code, 200)
        snaps_after = self.client.get("/api/bootstrap?season=2027").json()["snapshots"]
        self.assertTrue(any("pre_restore_" in s["version_tag"] for s in snaps_after))

    def test_07_monthly_depreciation_and_care_scope_pnl(self):
        self._login("202768", {"X-Forwarded-For": "203.0.113.70"})
        fa = self.client.post("/api/expenses", json={
            "season": "2027", "expense_date": "2027-02-01", "target_scope": "WHOLE_FARM",
            "category": "OTHER", "item_name": "Ống tưới 12tr", "quantity": 1, "unit": "bộ",
            "unit_price_vnd": 12000000, "is_fixed_asset": True, "useful_life_years": 2,
            "depreciation_start_year": 2027,
        })
        self.assertEqual(fa.status_code, 200)
        # Cả năm: 12tr / 2 = 6tr
        bs_yr = self.client.get("/api/bootstrap?season=2027&month=ALL").json()
        self.assertEqual(bs_yr["pnl_summary"]["depreciation_cost_vnd"], 6000000.0)
        # Riêng tháng 2027-02: 6tr / 12 = 500k
        bs_mo = self.client.get("/api/bootstrap?season=2027&month=2027-02").json()
        self.assertEqual(bs_mo["pnl_summary"]["depreciation_cost_vnd"], 500000.0)
        # Nhật ký cho Sầu riêng -> cộng vào DURIAN, không cộng vào COFFEE!
        plot_id = bs_yr["plots"][0]["id"]
        cl = self.client.post("/api/care-logs", json={
            "plot_id": plot_id, "season": "2027", "log_date": "2027-03-01",
            "activity_type": "PRUNING", "target_scope": "DURIAN",
            "title": "Tỉa cành sầu riêng", "labor_cost_vnd": 750000,
        })
        self.assertEqual(cl.status_code, 200)
        bs_pnl = self.client.get("/api/bootstrap?season=2027&month=ALL").json()["pnl_summary"]["rows"]
        dur_row = next(r for r in bs_pnl if r["key"] == "DURIAN")
        self.assertEqual(dur_row["cost_vnd"], 750000.0)
        # Cleanup
        self.client.delete(f"/api/expenses/{fa.json()['id']}")
        self.client.delete(f"/api/care-logs/{cl.json()['id']}")

    def test_08_validation_guards_and_encrypted_backup_download(self):
        self._login("202768", {"X-Forwarded-For": "203.0.113.80"})
        # Negative total_amount_vnd rejected (400)
        neg = self.client.post("/api/expenses", json={
            "season": "2027", "expense_date": "2027-04-01", "target_scope": "COFFEE",
            "category": "FERTILIZER", "item_name": "Âm", "quantity": 1, "unit": "kg",
            "unit_price_vnd": 1000, "total_amount_vnd": -50000,
        })
        self.assertEqual(neg.status_code, 400)
        # Supply restock negative stock blocked
        s = self.client.post("/api/supplies", json={
            "name": "Test NPK", "category": "FERTILIZER", "stock_quantity": 10,
            "min_threshold": 5, "unit": "kg", "unit_price_vnd": 10000,
        }).json()
        self.assertEqual(self.client.post(f"/api/supplies/{s['id']}/restock", json={"added_quantity": -99}).status_code, 400)
        self.client.delete(f"/api/supplies/{s['id']}")
        # Category referenced by expense cannot be deleted (409)
        ex = self.client.post("/api/expenses", json={
            "season": "2027", "expense_date": "2027-04-02", "target_scope": "COFFEE",
            "category": "FERTILIZER", "item_name": "Giữ danh mục", "quantity": 1, "unit": "kg", "unit_price_vnd": 1000,
        }).json()
        self.assertEqual(self.client.delete("/api/categories/FERTILIZER").status_code, 409)
        self.client.delete(f"/api/expenses/{ex['id']}")
        # Encrypted backup stored in snapshot_blobs & downloadable + decryptable
        enc_res = self.client.post("/api/snapshots/encrypted", json={"passphrase": "mat-khau-manh-2027"}).json()
        dl = self.client.get(enc_res["download_url"])
        self.assertEqual(dl.status_code, 200)
        dec = json.loads(farm_app.decrypt_payload_bytes(dl.content, "mat-khau-manh-2027").decode("utf-8"))
        self.assertTrue(dec["snapshot_meta"]["encrypted"])
        # Corrupted delimiter rejected
        with self.assertRaises(ValueError):
            farm_app.decrypt_payload_bytes(b"TPENC1|0123456789abcdefXbad", "mat-khau-manh-2027")
        # CTE write regex check in turso_db.py
        self.assertIsNotNone(turso_db._WRITE_SQL_RE.search("WITH cte AS (SELECT 1) INSERT INTO t VALUES (1)"))
        self.assertIsNone(turso_db._WRITE_SQL_RE.search("SELECT * FROM expenses"))

    def test_09_optimistic_locking_csv_export_multiseason_and_csp(self):
        self._login("202768", {"X-Forwarded-For": "203.0.113.90"})
        # CSP header present
        h = self.client.get("/api/health")
        self.assertIn("content-security-policy", {k.lower() for k in h.headers.keys()})
        # Create expense and test stale updated_at -> 409 Conflict
        c = self.client.post("/api/expenses", json={
            "season": "2027", "expense_date": "2027-07-01", "target_scope": "COFFEE",
            "category": "FERTILIZER", "item_name": "Test Conflict", "quantity": 1, "unit": "kg", "unit_price_vnd": 20000,
        })
        eid = c.json()["id"]
        # First update with matching expected_updated_at="" succeeds
        u1 = self.client.put(f"/api/expenses/{eid}", json={
            "season": "2027", "expense_date": "2027-07-01", "target_scope": "COFFEE",
            "category": "FERTILIZER", "item_name": "Test Conflict v1", "quantity": 1, "unit": "kg", "unit_price_vnd": 25000,
            "expected_updated_at": "",
        })
        self.assertEqual(u1.status_code, 200)
        # Second update with stale expected_updated_at="" fails with 409 Conflict!
        u2 = self.client.put(f"/api/expenses/{eid}", json={
            "season": "2027", "expense_date": "2027-07-01", "target_scope": "COFFEE",
            "category": "FERTILIZER", "item_name": "Stale Overwrite", "quantity": 1, "unit": "kg", "unit_price_vnd": 30000,
            "expected_updated_at": "",
        })
        self.assertEqual(u2.status_code, 409)
        # CSV export returns UTF-8 BOM + Vietnamese header
        for kind in ("expenses", "harvests", "pnl"):
            csv_r = self.client.get(f"/api/export/csv?kind={kind}&season=2027&month=ALL")
            self.assertEqual(csv_r.status_code, 200)
            self.assertTrue(csv_r.content.startswith(b"\xef\xbb\xbf"))
            self.assertIn("text/csv", csv_r.headers.get("content-type", ""))
        # Multi-season analytics returns 2027/2028/2029
        ms = self.client.get("/api/analytics/multi-season").json()
        season_keys = [r["season"] for r in ms["seasons"]]
        self.assertTrue({"2027", "2028", "2029"}.issubset(set(season_keys)))
        # Cleanup
        self.client.delete(f"/api/expenses/{eid}")


if __name__ == "__main__":
    unittest.main()
