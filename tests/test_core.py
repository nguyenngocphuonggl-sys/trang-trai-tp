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

    def test_10_pond_areas_and_inventory_example_100_60_40(self):
        self._login("202768", {"X-Forwarded-For": "203.0.113.100"})
        # 1. Diện tích ao: Ao 1 = 84 m2, Ao 2 = 75 m2, tổng = 159 m2
        bs0 = self.client.get("/api/bootstrap?season=2027&month=ALL").json()
        pa = bs0["pond_areas"]
        self.assertEqual(pa["pond_1"]["area_m2"], 84.0)
        self.assertEqual(pa["pond_2"]["area_m2"], 75.0)
        self.assertEqual(pa["total_m2"], 159.0)

        # 2. VÍ DỤ BẮT BUỘC: Mua 100 kg thức ăn × 15.000 đ/kg -> chưa tính chi phí
        p1 = self.client.post("/api/inventory/purchases", json={
            "purchase_date": "2027-01-05", "item_name": "Thức ăn cá", "unit": "kg",
            "quantity": 100, "unit_price_vnd": 15000, "category": "OTHER",
        })
        self.assertEqual(p1.status_code, 200)
        self.assertEqual(p1.json()["total_amount_vnd"], 1500000.0)
        bs_after_buy = self.client.get("/api/bootstrap?season=2027&month=2027-01").json()
        self.assertEqual(bs_after_buy["pnl_summary"]["issued_material_cost_vnd"], 0.0)
        self.assertEqual(bs_after_buy["pnl_summary"]["ending_inventory_value_vnd"], 1500000.0)

        # 3. Xuất dùng 60 kg cho Ao 1 -> chi phí = 900.000 đ, tồn = 40 kg (600.000 đ)
        i1 = self.client.post("/api/inventory/issues", json={
            "issue_date": "2027-01-20", "item_name": "Thức ăn cá", "unit": "kg",
            "quantity": 60, "target_type": "POND_1",
        })
        self.assertEqual(i1.status_code, 200)
        self.assertEqual(i1.json()["total_cost_vnd"], 900000.0)
        self.assertEqual(i1.json()["qty_after"], 40.0)
        self.assertEqual(i1.json()["val_after_vnd"], 600000.0)

        # 4. Kiểm tra P&L tháng 2027-01 -> chi phí 900.000 đ, tồn cuối 600.000 đ
        bs_jan = self.client.get("/api/bootstrap?season=2027&month=2027-01").json()
        self.assertEqual(bs_jan["pnl_summary"]["issued_material_cost_vnd"], 900000.0)
        self.assertEqual(bs_jan["pnl_summary"]["total_all_cost_vnd"], 900000.0)

        # 5. Chặn xuất vượt tồn tại ngày xuất (50 > 40) & chặn xóa phiếu mua đã xuất dùng
        over = self.client.post("/api/inventory/issues", json={
            "issue_date": "2027-01-25", "item_name": "Thức ăn cá", "unit": "kg",
            "quantity": 50, "target_type": "POND_1",
        })
        self.assertEqual(over.status_code, 400)
        self.assertEqual(self.client.delete(f"/api/inventory/purchases/{p1.json()['id']}").status_code, 400)

        # 6. Tự động chuyển 40 kg (600.000 đ) sang tồn đầu tháng sau (2027-02) và năm sau (2028)
        p2 = self.client.post("/api/inventory/purchases", json={
            "purchase_date": "2028-02-01", "item_name": "Thức ăn cá", "unit": "kg",
            "quantity": 60, "unit_price_vnd": 25000, "category": "OTHER",
        })
        self.assertEqual(p2.status_code, 200)
        led_m = self.client.get("/api/inventory/ledger?period=MONTH&season=2027").json()["rows"]
        jan = next(r for r in led_m if r["period"] == "2027-01" and r["item_name"] == "Thức ăn cá")
        feb = next(r for r in led_m if r["period"] == "2027-02" and r["item_name"] == "Thức ăn cá")
        self.assertEqual((jan["closing_qty"], jan["closing_val_vnd"]), (40.0, 600000.0))
        self.assertEqual((feb["opening_qty"], feb["opening_val_vnd"]), (40.0, 600000.0))
        led_y = self.client.get("/api/inventory/ledger?period=YEAR&season=2028").json()["rows"]
        y28 = next(r for r in led_y if r["period"] == "2028" and r["item_name"] == "Thức ăn cá")
        self.assertEqual((y28["opening_qty"], y28["opening_val_vnd"]), (40.0, 600000.0))

        # 7. Bình quân gia quyền: 40 kg @ 15k + 60 kg @ 25k = 100 kg / 2.100.000 đ -> 21.000 đ/kg
        i2 = self.client.post("/api/inventory/issues", json={
            "issue_date": "2028-02-10", "item_name": "Thức ăn cá", "unit": "kg",
            "quantity": 20, "target_type": "POND_2",
        })
        self.assertEqual(i2.status_code, 200)
        self.assertEqual(i2.json()["total_cost_vnd"], 420000.0)

        # Dọn dữ liệu thử
        self.client.delete(f"/api/inventory/issues/{i2.json()['id']}")
        self.client.delete(f"/api/inventory/purchases/{p2.json()['id']}")
        self.client.delete(f"/api/inventory/issues/{i1.json()['id']}")
        self.client.delete(f"/api/inventory/purchases/{p1.json()['id']}")

    def test_11_fixed_asset_partial_damage_gain_loss_and_repair(self):
        self._login("202768", {"X-Forwarded-For": "203.0.113.110"})
        fa = self.client.post("/api/expenses", json={
            "season": "2027", "expense_date": "2027-01-01", "target_scope": "WHOLE_FARM",
            "category": "EQUIPMENT", "item_name": "Máy bơm nước", "quantity": 5, "unit": "cái",
            "unit_price_vnd": 5000000, "is_fixed_asset": True, "useful_life_years": 5,
            "depreciation_start_year": 2027,
        })
        self.assertEqual(fa.status_code, 200)
        aid = fa.json()["id"]

        # Báo hỏng 2/5 máy tháng 2027-06 (đã trích 6 tháng = 1.000.000 đ -> GTCL = 9.000.000 đ), thu hồi 3.000.000 đ -> Lỗ 6.000.000 đ
        d1 = self.client.post(f"/api/assets/{aid}/events", json={
            "event_type": "DAMAGE", "event_date": "2027-06-15", "quantity_damaged": 2,
            "recovery_amount_vnd": 3000000, "reason": "Cháy mô tơ do ngập nước",
        })
        self.assertEqual(d1.status_code, 200)
        self.assertEqual(d1.json()["event"]["book_value_at_event_vnd"], 9000000.0)
        self.assertEqual(d1.json()["event"]["loss_vnd"], 6000000.0)

        # Tháng 2027-06 vẫn trích khấu hao đủ 5 máy (416.667 đ) + lỗ hỏng 6tr
        bs_jun = self.client.get("/api/bootstrap?season=2027&month=2027-06").json()["pnl_summary"]
        self.assertEqual(bs_jun["depreciation_cost_vnd"], 416667.0)
        self.assertEqual(bs_jun["asset_damage_loss_vnd"], 6000000.0)

        # Tháng 2027-07 ngừng trích phần hỏng (chỉ còn 3 máy -> 250.000 đ)
        bs_jul_before = self.client.get("/api/bootstrap?season=2027&month=2027-07").json()["pnl_summary"]
        self.assertEqual(bs_jul_before["depreciation_cost_vnd"], 250000.0)

        # Báo hỏng thêm 1 máy tháng 2027-07 với bồi thường 6.000.000 đ (> GTCL 4.416.667 đ) -> Thu nhập khác 1.583.333 đ
        d2 = self.client.post(f"/api/assets/{aid}/events", json={
            "event_type": "DAMAGE", "event_date": "2027-07-10", "quantity_damaged": 1,
            "recovery_amount_vnd": 6000000, "reason": "Bồi thường bảo hiểm",
        })
        self.assertEqual(d2.status_code, 200)
        self.assertEqual(d2.json()["event"]["gain_vnd"], 1583333.0)
        bs_jul_after = self.client.get("/api/bootstrap?season=2027&month=2027-07").json()["pnl_summary"]
        self.assertEqual(bs_jul_after["other_income_vnd"], 1583333.0)

        # Sửa chữa dùng tiếp tháng 2027-08: 1.200.000 đ -> ghi chi phí tháng sửa, 2 máy còn lại vẫn khấu hao 166.667 đ
        rep = self.client.post(f"/api/assets/{aid}/events", json={
            "event_type": "REPAIR", "event_date": "2027-08-05",
            "repair_cost_vnd": 1200000, "reason": "Thay phớt & bạc đạn",
        })
        self.assertEqual(rep.status_code, 200)
        bs_aug = self.client.get("/api/bootstrap?season=2027&month=2027-08").json()["pnl_summary"]
        self.assertEqual(bs_aug["asset_repair_cost_vnd"], 1200000.0)
        self.assertEqual(bs_aug["depreciation_cost_vnd"], 166667.0)

        # Chặn báo hỏng vượt số lượng còn lại (3 > 2)
        bad = self.client.post(f"/api/assets/{aid}/events", json={
            "event_type": "DAMAGE", "event_date": "2027-09-01", "quantity_damaged": 3, "reason": "Vượt SL",
        })
        self.assertEqual(bad.status_code, 400)

        # Dọn dữ liệu thử
        self.client.delete(f"/api/asset-events/{rep.json()['id']}")
        self.client.delete(f"/api/asset-events/{d2.json()['id']}")
        self.client.delete(f"/api/asset-events/{d1.json()['id']}")
        self.client.delete(f"/api/expenses/{aid}")

    def test_12_option_b_migration_no_delete_no_double_count(self):
        with farm_app.get_db() as conn:
            conn.execute(
                "INSERT INTO expenses (id, season, expense_date, target_scope, category, item_name, quantity, unit, unit_price_vnd, price_unit, total_amount_vnd, is_fixed_asset, migrated_to_inventory) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0)",
                ("EXP-OLD-MIG", "2027", "2027-12-24", "COFFEE", "FERTILIZER", "Phân bón cũ", 1000.0, "kg", 10000.0, "kg", 10000000.0),
            )
            conn.execute("DELETE FROM meta WHERE key = 'inventory_v611_migrated'")
        farm_app.init_database()
        with farm_app.get_db() as conn:
            old_row = conn.execute("SELECT migrated_to_inventory, deleted_at FROM expenses WHERE id = 'EXP-OLD-MIG'").fetchone()
            self.assertIsNotNone(old_row)
            self.assertIsNone(old_row["deleted_at"])
            self.assertEqual(old_row["migrated_to_inventory"], 1)
            pur_row = conn.execute("SELECT quantity, total_amount_vnd FROM material_purchases WHERE source_expense_id = 'EXP-OLD-MIG'").fetchone()
            self.assertIsNotNone(pur_row)
            self.assertEqual(pur_row["quantity"], 1000.0)
            self.assertEqual(pur_row["total_amount_vnd"], 10000000.0)
            # Cleanup
            conn.execute("DELETE FROM material_purchases WHERE source_expense_id = 'EXP-OLD-MIG'")
            conn.execute("DELETE FROM expenses WHERE id = 'EXP-OLD-MIG'")

    def test_13_long_term_asset_issue_and_repair_amortization(self):
        self._login("202768", {"X-Forwarded-For": "203.0.113.130"})
        # 1. Mua máy bơm 6.000.000 đ (Tài sản dùng lâu) ngày 2027-01-05 -> chưa xuất nên tồn kho, chưa khấu hao
        pur = self.client.post("/api/inventory/purchases", json={
            "purchase_date": "2027-01-05",
            "item_name": "Máy bơm test 3HP",
            "item_type": "LONG_TERM_ASSET",
            "unit": "cái",
            "quantity": 1,
            "unit_price_vnd": 6000000,
            "category": "EQUIPMENT",
        })
        self.assertEqual(pur.status_code, 200)
        pid = pur.json()["id"]

        bs_jan = self.client.get("/api/bootstrap?season=2027&month=2027-01").json()
        self.assertEqual(bs_jan["pnl_summary"]["depreciation_cost_vnd"], 0.0)
        self.assertEqual(bs_jan["pnl_summary"]["issued_material_cost_vnd"], 0.0)
        self.assertEqual(bs_jan["inventory_ledger"]["total_stock_value_vnd"], 6000000.0)

        # 2. Xuất sử dụng tài sản dùng lâu ngày 2027-02-01, khấu hao 60 tháng -> tự tạo TSCĐ, trích ngay từ 2027-02 (100.000 đ/tháng)
        iss = self.client.post("/api/inventory/issues", json={
            "issue_date": "2027-02-01",
            "item_name": "Máy bơm test 3HP",
            "item_type": "LONG_TERM_ASSET",
            "useful_life_months": 60,
            "unit": "cái",
            "quantity": 1,
            "target_type": "POND_1",
        })
        self.assertEqual(iss.status_code, 200)
        iid = iss.json()["id"]
        aid = iss.json()["created_asset_id"]
        self.assertTrue(bool(aid))

        # Không tính trùng giá trị xuất vào chi phí; chỉ trích 100.000 đ/tháng từ 2027-02
        bs_feb = self.client.get("/api/bootstrap?season=2027&month=2027-02").json()
        self.assertEqual(bs_feb["pnl_summary"]["issued_material_cost_vnd"], 0.0)
        self.assertEqual(bs_feb["pnl_summary"]["depreciation_cost_vnd"], 100000.0)
        self.assertEqual(bs_feb["pnl_summary"]["total_all_cost_vnd"], 100000.0)
        self.assertEqual(bs_feb["inventory_ledger"]["total_stock_value_vnd"], 0.0)

        # 3. Báo hỏng -> Sửa để dùng tiếp ngày 2027-03-10: 600.000 đ, phân bổ 6 tháng -> thêm 100.000 đ/tháng (T3..T8)
        rep = self.client.post(f"/api/assets/{aid}/events", json={
            "event_type": "REPAIR",
            "event_date": "2027-03-08",
            "repair_date": "2027-03-10",
            "repair_content": "Quấn lại mô tơ máy bơm",
            "repair_cost_vnd": 600000,
            "allocation_months": 6,
            "reason": "Cháy cuộn dây",
        })
        self.assertEqual(rep.status_code, 200)
        ev_id = rep.json()["id"]

        for m in ("2027-03", "2027-04", "2027-05", "2027-06", "2027-07", "2027-08"):
            bs_m = self.client.get(f"/api/bootstrap?season=2027&month={m}").json()
            self.assertEqual(bs_m["pnl_summary"]["depreciation_cost_vnd"], 100000.0, f"month {m}")
            self.assertEqual(bs_m["pnl_summary"]["asset_repair_cost_vnd"], 100000.0, f"month {m}")
            self.assertEqual(bs_m["pnl_summary"]["total_all_cost_vnd"], 200000.0, f"month {m}")
            self.assertEqual(len(bs_m["depreciation_summary"]["repair_items"]), 1)
            self.assertEqual(bs_m["depreciation_summary"]["items"][0]["active_quantity"], 1.0)

        # Tháng 2027-09 hết 6 tháng phân bổ sửa chữa -> chỉ còn khấu hao gốc 100.000 đ/tháng
        bs_sep = self.client.get("/api/bootstrap?season=2027&month=2027-09").json()
        self.assertEqual(bs_sep["pnl_summary"]["depreciation_cost_vnd"], 100000.0)
        self.assertEqual(bs_sep["pnl_summary"]["asset_repair_cost_vnd"], 0.0)
        self.assertEqual(bs_sep["pnl_summary"]["total_all_cost_vnd"], 100000.0)

        # 4. Xóa mềm phiếu xuất -> tự xóa mềm TSCĐ liên kết & hoàn tồn kho
        self.client.delete(f"/api/asset-events/{ev_id}")
        self.client.delete(f"/api/inventory/issues/{iid}")
        bs_after_del = self.client.get("/api/bootstrap?season=2027&month=2027-02").json()
        self.assertEqual(len(bs_after_del["depreciation_summary"]["items"]), 0)
        self.assertEqual(bs_after_del["inventory_ledger"]["total_stock_value_vnd"], 6000000.0)

        # Cleanup
        self.client.delete(f"/api/inventory/purchases/{pid}")

    def test_14_asset_hold_broken_and_monthly_schedule(self):
        """Kiểm chứng v6.14.0: trạng thái BROKEN -> REPAIR -> ACTIVE, tiến độ % & lịch khấu hao từng tháng, phân bổ sửa chữa đã/còn lại."""
        self._login("202768", {"X-Forwarded-For": "203.0.113.131"})
        # Mua + xuất máy bơm 6.000.000 đ, 60 tháng bắt đầu từ 2026-01
        pur = self.client.post("/api/inventory/purchases", json={
            "purchase_date": "2026-01-02",
            "item_name": "Máy bơm mẫu v614",
            "item_type": "LONG_TERM_ASSET",
            "unit": "cái",
            "quantity": 1,
            "unit_price_vnd": 6000000,
            "category": "EQUIPMENT",
        })
        self.assertEqual(pur.status_code, 200)
        pid = pur.json()["id"]
        iss = self.client.post("/api/inventory/issues", json={
            "issue_date": "2026-01-05",
            "item_name": "Máy bơm mẫu v614",
            "item_type": "LONG_TERM_ASSET",
            "useful_life_months": 60,
            "unit": "cái",
            "quantity": 1,
            "target_type": "GENERAL",
        })
        self.assertEqual(iss.status_code, 200)
        iid = iss.json()["id"]
        aid = iss.json()["created_asset_id"]

        # Sau 24 tháng (đến hết 2027-12): đã KH 2.400.000, còn 3.600.000 (36 tháng), 40%
        bs24 = self.client.get("/api/bootstrap?season=2027&month=2027-12").json()
        fa = next(x for x in bs24["depreciation_summary"]["items"] if x["id"] == aid)
        self.assertEqual(fa["asset_status"], "ACTIVE")
        self.assertEqual(fa["monthly_depreciation_vnd"], 100000.0)
        self.assertEqual(fa["months_depreciated"], 24)
        self.assertEqual(fa["months_remaining"], 36)
        self.assertEqual(fa["depreciated_pct"], 40)
        self.assertEqual(fa["accumulated_depreciation_vnd"], 2400000.0)
        self.assertEqual(fa["remaining_value_vnd"], 3600000.0)
        self.assertEqual(len(fa["monthly_schedule"]), 60)
        self.assertTrue(any(r["ym"] == "2027-12" and r["is_current"] for r in fa["monthly_schedule"]))

        # Báo hỏng (chờ sửa) -> trạng thái chuyển sang BROKEN
        hb = self.client.post(f"/api/assets/{aid}/events", json={
            "event_type": "HOLD_BROKEN",
            "event_date": "2027-11-10",
            "quantity_damaged": 1,
            "reason": "Kẹt cánh bơm",
        })
        self.assertEqual(hb.status_code, 200)
        hb_id = hb.json()["id"]
        bs_brk = self.client.get("/api/bootstrap?season=2027&month=2027-12").json()
        fa_brk = next(x for x in bs_brk["depreciation_summary"]["items"] if x["id"] == aid)
        self.assertEqual(fa_brk["asset_status"], "BROKEN")

        # Sửa chữa 600.000 đ, phân bổ 6 tháng từ 2027-11 -> quay lại ACTIVE; tại 2027-12 (qua 2 tháng): đã phân bổ 200.000, còn 400.000
        rp = self.client.post(f"/api/assets/{aid}/events", json={
            "event_type": "REPAIR",
            "event_date": "2027-11-12",
            "repair_date": "2027-11-12",
            "repair_content": "Thay phớt & vòng bi",
            "repair_cost_vnd": 600000,
            "allocation_months": 6,
            "reason": "Hỏng phớt",
            "note": "Bảo hành 6 tháng",
        })
        self.assertEqual(rp.status_code, 200)
        rp_id = rp.json()["id"]
        bs_rep = self.client.get("/api/bootstrap?season=2027&month=2027-12").json()
        fa_rep = next(x for x in bs_rep["depreciation_summary"]["items"] if x["id"] == aid)
        self.assertEqual(fa_rep["asset_status"], "ACTIVE")
        self.assertEqual(fa_rep["total_repair_spent_vnd"], 600000.0)
        rep_item = next(r for r in bs_rep["depreciation_summary"]["repair_items"] if r["id"] == rp_id)
        self.assertEqual(rep_item["months_amortized"], 2)
        self.assertEqual(rep_item["accumulated_amortized_vnd"], 200000.0)
        self.assertEqual(rep_item["remaining_value_vnd"], 400000.0)

        # Cleanup
        self.client.delete(f"/api/asset-events/{rp_id}")
        self.client.delete(f"/api/asset-events/{hb_id}")
        self.client.delete(f"/api/inventory/issues/{iid}")
        self.client.delete(f"/api/inventory/purchases/{pid}")

    def test_15_guava_distinct_labels_and_proximity_warning(self):
        """Kiểm chứng v6.29.0: giữ 2 cây ổi đổi tên phân biệt + cảnh báo khoảng cách 3.0m khi ghim/dời cây + RBAC."""
        # 1. Đổi tên idempotent 2 cây ổi CT-* (không xóa cây nào!)
        with farm_app.get_db() as conn:
            conn.execute(
                "INSERT OR REPLACE INTO custom_trees (id, tree_type, name, x, z, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                ("CT-202612291657228508", "GUAVA", "Cây ổi", 31.32, -20.07, "", "2026-12-29 16:57:22"),
            )
            conn.execute(
                "INSERT OR REPLACE INTO custom_trees (id, tree_type, name, x, z, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
                ("CT-202612291659040829", "GUAVA", "Cây ổi", 1.07, 23.8, "", "2026-12-29 16:59:04"),
            )
            conn.execute("DELETE FROM meta WHERE key = 'guava_distinct_labels_v6290'")
        farm_app.init_database()
        self._login("202768", {"X-Forwarded-For": "203.0.113.150"})
        items = self.client.get("/api/custom-trees").json()["items"]
        g1 = next(x for x in items if x["id"] == "CT-202612291657228508")
        g2 = next(x for x in items if x["id"] == "CT-202612291659040829")
        self.assertEqual(g1["name"], "Cây ổi (Ao 2)")
        self.assertEqual(g2["name"], "Cây ổi (Nhà kho)")

        # 2. Ghim xa (> 3.0 m) -> lưu thẳng 200
        far = self.client.post("/api/custom-trees", json={
            "tree_type": "MANGO", "name": "Xoài test xa", "x": 60.0, "z": 60.0,
        })
        self.assertEqual(far.status_code, 200)
        far_id = far.json()["id"]

        # 3. Ghim gần (<= 3.0 m) không confirm_overlap -> 409 PROXIMITY_WARNING, KHÔNG lưu
        count_before = len(self.client.get("/api/custom-trees").json()["items"])
        near = self.client.post("/api/custom-trees", json={
            "tree_type": "ORANGE", "name": "Cam test gần", "x": 32.5, "z": -19.5,
        })
        self.assertEqual(near.status_code, 409)
        det = near.json()["detail"]
        self.assertEqual(det["code"], "PROXIMITY_WARNING")
        self.assertEqual(det["threshold_m"], 3.0)
        self.assertEqual(det["nearest"]["name"], "Cây ổi (Ao 2)")
        self.assertIn("quá gần cây đã có", det["message"])
        self.assertEqual(len(self.client.get("/api/custom-trees").json()["items"]), count_before)

        # 4. Ghim gần có confirm_overlap=True -> lưu được 200
        near_ok = self.client.post("/api/custom-trees", json={
            "tree_type": "ORANGE", "name": "Cam test gần", "x": 32.5, "z": -19.5, "confirm_overlap": True,
        })
        self.assertEqual(near_ok.status_code, 200)
        near_id = near_ok.json()["id"]

        # 5. Dời cây vào sát cây khác (<= 3.0 m) -> 409 giữ nguyên tọa độ cũ; confirm_overlap=True -> 200
        mv_warn = self.client.put(f"/api/custom-trees/{far_id}", json={
            "tree_type": "MANGO", "name": "Xoài test xa", "x": 2.0, "z": 24.5,
        })
        self.assertEqual(mv_warn.status_code, 409)
        self.assertEqual(mv_warn.json()["detail"]["nearest"]["name"], "Cây ổi (Nhà kho)")
        after_cancel = next(x for x in self.client.get("/api/custom-trees").json()["items"] if x["id"] == far_id)
        self.assertEqual((after_cancel["x"], after_cancel["z"]), (60.0, 60.0))

        # Chỉ đổi tên (dời 0m) -> không cảnh báo
        rename_ok = self.client.put(f"/api/custom-trees/{near_id}", json={
            "tree_type": "ORANGE", "name": "Cam test đổi tên", "x": 32.5, "z": -19.5,
        })
        self.assertEqual(rename_ok.status_code, 200)

        # Dời có confirm_overlap=True -> thành công
        mv_ok = self.client.put(f"/api/custom-trees/{far_id}", json={
            "tree_type": "MANGO", "name": "Xoài test xa", "x": 2.0, "z": 24.5, "confirm_overlap": True,
        })
        self.assertEqual(mv_ok.status_code, 200)
        after_ok = next(x for x in self.client.get("/api/custom-trees").json()["items"] if x["id"] == far_id)
        self.assertEqual((after_ok["x"], after_ok["z"]), (2.0, 24.5))

        # 6. Chặn quyền AI chỉ đọc và VIEWER ngay cả khi gửi confirm_overlap=True
        ai_block = self.client.post(
            "/api/custom-trees",
            json={"tree_type": "AVOCADO", "name": "Bơ AI", "x": 70.0, "z": 70.0, "confirm_overlap": True},
            headers={"X-TP-AI-Mode": "read-only"},
        )
        self.assertEqual(ai_block.status_code, 403)
        self._login("333444", {"X-Forwarded-For": "203.0.113.151"})
        vw_block = self.client.post("/api/custom-trees", json={
            "tree_type": "AVOCADO", "name": "Bơ VIEWER", "x": 70.0, "z": 70.0, "confirm_overlap": True,
        })
        self.assertEqual(vw_block.status_code, 403)

        # Cleanup (trả quyền ADMIN)
        self._login("202768", {"X-Forwarded-For": "203.0.113.152"})
        self.client.delete(f"/api/custom-trees/{far_id}")
        self.client.delete(f"/api/custom-trees/{near_id}")
        self.client.delete("/api/custom-trees/CT-202612291657228508")
        self.client.delete("/api/custom-trees/CT-202612291659040829")


if __name__ == "__main__":
    unittest.main()
