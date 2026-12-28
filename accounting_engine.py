# -*- coding: utf-8 -*-
"""
Bộ máy kế toán kho vật tư (Bình quân gia quyền) & Khấu hao tài sản cố định (Báo hỏng / Sửa chữa) — v6.11.0
Thuần Python, không phụ thuộc DB/HTTP -> dễ kiểm thử & tái sử dụng đồng nhất ở mọi API.
"""

from __future__ import annotations

import re
from collections import defaultdict
from typing import Any, Dict, List, Optional, Tuple


UNIT_TO_KG = {"kg": 1.0, "yến": 10.0, "tạ": 100.0, "tấn": 1000.0}


def normalize_item_key(item_name: str, unit: str) -> str:
    clean_name = re.sub(r"\s+", " ", (item_name or "").strip().lower())
    clean_unit = re.sub(r"\s+", " ", (unit or "").strip().lower())
    return f"{clean_name}|{clean_unit}"


def calc_purchase_total(quantity: float, unit: str, unit_price_vnd: float, price_unit: str = "") -> float:
    u_key = (unit or "").strip().lower()
    p_key = (price_unit or unit or "").strip().lower()
    if u_key in UNIT_TO_KG and p_key in UNIT_TO_KG:
        return round(float(quantity) * (UNIT_TO_KG[u_key] / UNIT_TO_KG[p_key]) * float(unit_price_vnd), 0)
    return round(float(quantity) * float(unit_price_vnd), 0)


def _ym_to_int(ym: str) -> int:
    y, m = ym.split("-", 1)
    return int(y) * 12 + (int(m) - 1)


def _int_to_ym(val: int) -> str:
    return f"{val // 12:04d}-{(val % 12) + 1:02d}"


def compute_inventory_ledger(
    purchases: List[Dict[str, Any]],
    issues: List[Dict[str, Any]],
    strict_validate: bool = False,
) -> Dict[str, Any]:
    """
    Tính sổ Nhập – Xuất – Tồn theo phương pháp BÌNH QUÂN GIA QUYỀN động theo ngày.
    - Mua vào (purchase): chỉ làm tăng tồn kho, KHÔNG tính vào chi phí.
    - Xuất sử dụng (issue): lấy đơn giá bình quân gia quyền tại đúng thời điểm xuất để tính chi phí.
    - Tồn cuối tháng trước / năm trước tự động chuyển sang tồn đầu tháng sau / năm sau.
    """
    by_item_events: Dict[str, List[Tuple[str, int, str, Dict[str, Any]]]] = defaultdict(list)
    item_meta: Dict[str, Dict[str, str]] = {}

    for p in purchases:
        if p.get("deleted_at"):
            continue
        k = p.get("item_key") or normalize_item_key(p.get("item_name", ""), p.get("unit", ""))
        it_type = str(p.get("item_type") or "CONSUMABLE").upper()
        if it_type not in {"CONSUMABLE", "LONG_TERM_ASSET"}:
            it_type = "CONSUMABLE"
        meta = item_meta.setdefault(k, {"item_key": k, "item_name": p.get("item_name", ""), "unit": p.get("unit", ""), "category": p.get("category", "OTHER"), "item_type": it_type})
        if it_type == "LONG_TERM_ASSET":
            meta["item_type"] = "LONG_TERM_ASSET"
        by_item_events[k].append((str(p.get("purchase_date") or ""), 0, str(p.get("id") or ""), p))

    for iss in issues:
        if iss.get("deleted_at"):
            continue
        k = iss.get("item_key") or normalize_item_key(iss.get("item_name", ""), iss.get("unit", ""))
        it_type = str(iss.get("item_type") or "CONSUMABLE").upper()
        if it_type not in {"CONSUMABLE", "LONG_TERM_ASSET"}:
            it_type = "CONSUMABLE"
        item_meta.setdefault(k, {"item_key": k, "item_name": iss.get("item_name", ""), "unit": iss.get("unit", ""), "category": iss.get("category", "OTHER"), "item_type": it_type})
        by_item_events[k].append((str(iss.get("issue_date") or ""), 1, str(iss.get("id") or ""), iss))

    issues_enriched: Dict[str, Dict[str, Any]] = {}
    items_stock: List[Dict[str, Any]] = []
    monthly_rows: List[Dict[str, Any]] = []
    yearly_rows: List[Dict[str, Any]] = []
    errors: List[str] = []

    all_months_global = sorted(
        {str(p.get("purchase_date") or "")[:7] for p in purchases if not p.get("deleted_at") and len(str(p.get("purchase_date") or "")) >= 7}
        | {str(i.get("issue_date") or "")[:7] for i in issues if not i.get("deleted_at") and len(str(i.get("issue_date") or "")) >= 7}
    )
    all_years_global = sorted({ym[:4] for ym in all_months_global if len(ym) >= 4})

    for k in sorted(by_item_events.keys()):
        meta = item_meta[k]
        events = sorted(by_item_events[k], key=lambda t: (t[0], t[1], t[2]))
        qty = 0.0
        val = 0.0
        month_in_qty: Dict[str, float] = defaultdict(float)
        month_in_val: Dict[str, float] = defaultdict(float)
        month_out_qty: Dict[str, float] = defaultdict(float)
        month_out_val: Dict[str, float] = defaultdict(float)
        tot_in_qty = 0.0
        tot_in_val = 0.0
        tot_out_qty = 0.0
        tot_out_val = 0.0
        first_ym: Optional[str] = None
        last_ym: Optional[str] = None

        for ev_date, ev_kind, ev_id, rec in events:
            ym = ev_date[:7] if len(ev_date) >= 7 else ""
            if ym:
                first_ym = ym if first_ym is None or ym < first_ym else first_ym
                last_ym = ym if last_ym is None or ym > last_ym else last_ym

            if ev_kind == 0:
                pq = float(rec.get("quantity") or 0)
                pv = float(rec.get("total_amount_vnd") or 0)
                qty += pq
                val += pv
                tot_in_qty += pq
                tot_in_val += pv
                if ym:
                    month_in_qty[ym] += pq
                    month_in_val[ym] += pv
            else:
                iq = float(rec.get("quantity") or 0)
                if iq > qty + 1e-9:
                    msg = (
                        f"Không thể xuất {iq:g} {meta['unit']} '{meta['item_name']}' ngày {ev_date}: "
                        f"tồn kho tại ngày xuất chỉ còn {round(qty, 4):g} {meta['unit']}."
                    )
                    errors.append(msg)
                    if strict_validate:
                        raise ValueError(msg)
                avg_price = (val / qty) if qty > 1e-12 else 0.0
                if abs(iq - qty) <= 1e-9:
                    iv = round(max(0.0, val), 0)
                    qty = 0.0
                    val = 0.0
                else:
                    iv = round(min(max(0.0, val), iq * avg_price), 0) if qty > 0 else 0.0
                    qty = max(0.0, round(qty - iq, 6))
                    val = max(0.0, round(val - iv, 2))
                tot_out_qty += iq
                tot_out_val += iv
                if ym:
                    month_out_qty[ym] += iq
                    month_out_val[ym] += iv
                eff_type = str(rec.get("item_type") or meta.get("item_type") or "CONSUMABLE").upper()
                if eff_type not in {"CONSUMABLE", "LONG_TERM_ASSET"}:
                    eff_type = "CONSUMABLE"
                issues_enriched[ev_id] = {
                    **rec,
                    "item_type": eff_type,
                    "unit_cost_vnd": round(avg_price, 2),
                    "total_cost_vnd": iv,
                    "qty_after": round(qty, 4),
                    "val_after_vnd": round(val, 0),
                }

        # Roll-forward theo tháng (kể cả tháng không phát sinh để tự chuyển tồn đầu!)
        if first_ym and last_ym:
            end_ym = max(last_ym, all_months_global[-1] if all_months_global else last_ym)
            cur_m_int = _ym_to_int(first_ym)
            end_m_int = _ym_to_int(end_ym)
            run_q = 0.0
            run_v = 0.0
            year_stats: Dict[str, Dict[str, float]] = {}

            while cur_m_int <= end_m_int:
                ym = _int_to_ym(cur_m_int)
                yr = ym[:4]
                oq, ov = run_q, run_v
                iq_m, iv_m = month_in_qty[ym], month_in_val[ym]
                eq_m, ev_m = month_out_qty[ym], month_out_val[ym]
                cq = max(0.0, round(oq + iq_m - eq_m, 4))
                cv = max(0.0, round(ov + iv_m - ev_m, 0)) if cq > 1e-9 else 0.0
                monthly_rows.append({
                    "period": ym,
                    "year": yr,
                    "item_key": k,
                    "item_name": meta["item_name"],
                    "unit": meta["unit"],
                    "category": meta["category"],
                    "item_type": meta.get("item_type", "CONSUMABLE"),
                    "opening_qty": round(oq, 4),
                    "opening_val_vnd": round(ov, 0),
                    "purchased_qty": round(iq_m, 4),
                    "purchased_val_vnd": round(iv_m, 0),
                    "issued_qty": round(eq_m, 4),
                    "issued_val_vnd": round(ev_m, 0),
                    "closing_qty": cq,
                    "closing_val_vnd": cv,
                    "avg_unit_price_vnd": round(cv / cq, 0) if cq > 1e-9 else 0.0,
                })
                if yr not in year_stats:
                    year_stats[yr] = {
                        "opening_qty": oq,
                        "opening_val_vnd": ov,
                        "purchased_qty": 0.0,
                        "purchased_val_vnd": 0.0,
                        "issued_qty": 0.0,
                        "issued_val_vnd": 0.0,
                        "closing_qty": cq,
                        "closing_val_vnd": cv,
                    }
                ys = year_stats[yr]
                ys["purchased_qty"] += iq_m
                ys["purchased_val_vnd"] += iv_m
                ys["issued_qty"] += eq_m
                ys["issued_val_vnd"] += ev_m
                ys["closing_qty"] = cq
                ys["closing_val_vnd"] = cv
                run_q, run_v = cq, cv
                cur_m_int += 1

            for yr in sorted(year_stats.keys()):
                ys = year_stats[yr]
                cq = round(ys["closing_qty"], 4)
                cv = round(ys["closing_val_vnd"], 0) if cq > 1e-9 else 0.0
                yearly_rows.append({
                    "period": yr,
                    "year": yr,
                    "item_key": k,
                    "item_name": meta["item_name"],
                    "unit": meta["unit"],
                    "category": meta["category"],
                    "item_type": meta.get("item_type", "CONSUMABLE"),
                    "opening_qty": round(ys["opening_qty"], 4),
                    "opening_val_vnd": round(ys["opening_val_vnd"], 0),
                    "purchased_qty": round(ys["purchased_qty"], 4),
                    "purchased_val_vnd": round(ys["purchased_val_vnd"], 0),
                    "issued_qty": round(ys["issued_qty"], 4),
                    "issued_val_vnd": round(ys["issued_val_vnd"], 0),
                    "closing_qty": cq,
                    "closing_val_vnd": cv,
                    "avg_unit_price_vnd": round(cv / cq, 0) if cq > 1e-9 else 0.0,
                })

        final_qty = round(qty, 4)
        final_val = round(val, 0) if final_qty > 1e-9 else 0.0
        items_stock.append({
            "item_key": k,
            "item_name": meta["item_name"],
            "unit": meta["unit"],
            "category": meta["category"],
            "item_type": meta.get("item_type", "CONSUMABLE"),
            "stock_qty": final_qty,
            "stock_value_vnd": final_val,
            "avg_unit_price_vnd": round(final_val / final_qty, 0) if final_qty > 1e-9 else 0.0,
            "total_purchased_qty": round(tot_in_qty, 4),
            "total_purchased_val_vnd": round(tot_in_val, 0),
            "total_issued_qty": round(tot_out_qty, 4),
            "total_issued_val_vnd": round(tot_out_val, 0),
        })

    return {
        "items_stock": items_stock,
        "issues_enriched": issues_enriched,
        "monthly_rows": sorted(monthly_rows, key=lambda r: (r["period"], r["item_name"].lower()), reverse=True),
        "yearly_rows": sorted(yearly_rows, key=lambda r: (r["period"], r["item_name"].lower()), reverse=True),
        "total_stock_value_vnd": round(sum(x["stock_value_vnd"] for x in items_stock), 0),
        "available_months": all_months_global,
        "available_years": all_years_global,
        "errors": errors,
    }


def compute_fixed_assets_schedule(
    all_fixed_assets: List[Dict[str, Any]],
    asset_events: List[Dict[str, Any]],
    target_year: Optional[int],
    month_filter: str,
    max_active_year: int,
    scopes: List[str],
) -> Dict[str, Any]:
    """
    Tính khấu hao đường thẳng theo từng tháng cho TSCĐ, có xử lý:
    - Báo hỏng (DAMAGE): ngừng trích khấu hao phần hỏng TỪ THÁNG SAU tháng báo hỏng;
      phần còn lại tiếp tục khấu hao bình thường.
      GTCL phần hỏng = Nguyên giá phần hỏng - Khấu hao đã trích (tính đến hết tháng báo hỏng).
      Nếu Thu hồi < GTCL -> Lỗ 1 lần vào chi phí tháng báo hỏng.
      Nếu Thu hồi > GTCL -> Thu nhập khác 1 lần của tháng báo hỏng.
    - Sửa chữa dùng tiếp (REPAIR): ghi tiền sửa vào chi phí tháng sửa, giữ nguyên khấu hao.
    """
    events_by_asset: Dict[str, List[Dict[str, Any]]] = defaultdict(list)
    for ev in asset_events:
        if not ev.get("deleted_at"):
            events_by_asset[ev["asset_expense_id"]].append(ev)

    depreciation_schedule: List[Dict[str, Any]] = []
    depreciation_by_scope: Dict[str, float] = {sc: 0.0 for sc in scopes}
    damage_loss_by_scope: Dict[str, float] = {sc: 0.0 for sc in scopes}
    repair_cost_by_scope: Dict[str, float] = {sc: 0.0 for sc in scopes}
    disposal_gain_total = 0.0
    total_depreciation_vnd = 0.0
    total_damage_loss_vnd = 0.0
    total_repair_cost_vnd = 0.0
    total_orig_cost = 0.0
    total_remaining = 0.0
    cash_outflow_fa = 0.0
    enriched_events_all: List[Dict[str, Any]] = []
    repair_amortization_schedule: List[Dict[str, Any]] = []
    total_repair_remaining = 0.0
    total_repair_orig = 0.0

    is_month_view = bool(month_filter and month_filter != "ALL" and len(month_filter) >= 7 and month_filter[:4].isdigit())
    filter_ym = month_filter[:7] if is_month_view else ""
    filter_yr = int(filter_ym[:4]) if is_month_view else None

    for fa in all_fixed_assets:
        fa = dict(fa)
        aid = fa["id"]
        orig_cost = float(fa.get("total_amount_vnd") or 0)
        salvage = max(0.0, min(orig_cost, float(fa.get("salvage_value_vnd") or 0)))
        orig_qty = max(1.0, float(fa.get("quantity") or 1.0))
        life = max(1, int(fa.get("useful_life_years") or 1))
        life_months_raw = int(fa.get("useful_life_months") or 0)
        total_months = life_months_raw if life_months_raw >= 1 else life * 12
        try:
            start_yr = int(fa.get("depreciation_start_year") or 0)
            if start_yr < 1990:
                start_yr = int(str(fa.get("expense_date") or fa.get("season") or "2027")[:4])
        except Exception:
            start_yr = 2027
        start_ym_raw = str(fa.get("depreciation_start_ym") or "").strip()
        if len(start_ym_raw) >= 7 and start_ym_raw[:4].isdigit() and start_ym_raw[4] == "-" and start_ym_raw[5:7].isdigit():
            start_ym_int = _ym_to_int(start_ym_raw[:7])
            start_yr = start_ym_int // 12
        else:
            start_ym_int = start_yr * 12  # bắt đầu từ tháng 01 của start_yr (tương thích 100% test_07)
        end_ym_int = start_ym_int + total_months - 1
        start_ym_str = _int_to_ym(start_ym_int)
        end_ym_str = _int_to_ym(end_ym_int)
        end_yr = end_ym_int // 12

        per_unit_orig = orig_cost / orig_qty
        per_unit_salvage = salvage / orig_qty
        per_unit_base = max(0.0, per_unit_orig - per_unit_salvage)
        monthly_dep_per_unit = per_unit_base / total_months
        annual_dep_initial = round(monthly_dep_per_unit * orig_qty * 12, 0)

        evs = sorted(events_by_asset.get(aid, []), key=lambda e: (str(e.get("event_date") or ""), str(e.get("id") or "")))
        damaged_by_month: List[Tuple[str, float]] = []
        damaged_qty_total = 0.0
        fa_events_out: List[Dict[str, Any]] = []
        fa_loss_period = 0.0
        fa_gain_period = 0.0
        fa_repair_period = 0.0
        total_repair_spent_vnd = 0.0
        latest_hold_broken_key = ""
        latest_repair_key = ""
        sc = fa.get("target_scope") if fa.get("target_scope") in depreciation_by_scope else "WHOLE_FARM"

        for ev in evs:
            ev_copy = dict(ev)
            ev_date = str(ev.get("event_date") or "")
            ev_ym = ev_date[:7] if len(ev_date) >= 7 else f"{ev.get('season', start_yr)}-01"
            ev_yr = int(ev_ym[:4]) if ev_ym[:4].isdigit() else start_yr
            ev_sort_key = f"{ev_date}|{ev.get('created_at') or ''}|{ev.get('id') or ''}"
            in_period = (ev_ym == filter_ym) if is_month_view else (target_year is None or ev_yr == target_year)

            if ev.get("event_type") == "DAMAGE":
                dq = max(0.0, min(orig_qty - damaged_qty_total, float(ev.get("quantity_damaged") or 0)))
                rec_amt = max(0.0, float(ev.get("recovery_amount_vnd") or 0))
                ev_ym_int = _ym_to_int(ev_ym)
                months_elapsed_incl = max(0, min(total_months, ev_ym_int - start_ym_int + 1))
                accum_part = min(dq * per_unit_base, dq * monthly_dep_per_unit * months_elapsed_incl)
                bv_part = round(max(0.0, dq * per_unit_orig - accum_part), 0)
                diff = round(rec_amt - bv_part, 0)
                loss_v = abs(diff) if diff < 0 else 0.0
                gain_v = diff if diff > 0 else 0.0
                ev_copy["book_value_at_event_vnd"] = bv_part
                ev_copy["loss_vnd"] = loss_v
                ev_copy["gain_vnd"] = gain_v
                ev_copy["accum_dep_damaged_vnd"] = round(accum_part, 0)
                ev_copy["months_depreciated"] = months_elapsed_incl
                damaged_by_month.append((ev_ym, dq))
                damaged_qty_total += dq
                if in_period:
                    fa_loss_period += loss_v
                    fa_gain_period += gain_v
                    damage_loss_by_scope[sc] += loss_v
                    total_damage_loss_vnd += loss_v
                    disposal_gain_total += gain_v
            elif ev.get("event_type") == "HOLD_BROKEN":
                ev_copy["loss_vnd"] = 0.0
                ev_copy["gain_vnd"] = 0.0
                if ev_sort_key >= latest_hold_broken_key:
                    latest_hold_broken_key = ev_sort_key
            else:
                rep_cost = max(0.0, float(ev.get("repair_cost_vnd") or 0))
                total_repair_spent_vnd += rep_cost
                rep_sort_key = f"{str(ev.get('repair_date') or ev_date)}|{ev.get('created_at') or ''}|{ev.get('id') or ''}"
                if rep_sort_key >= latest_repair_key:
                    latest_repair_key = rep_sort_key
                alloc_m = max(1, int(ev.get("allocation_months") or 1))
                rep_date = str(ev.get("repair_date") or ev_date or "")
                rep_start_ym = rep_date[:7] if len(rep_date) >= 7 and rep_date[4] == "-" else ev_ym
                rep_start_int = _ym_to_int(rep_start_ym)
                rep_end_int = rep_start_int + alloc_m - 1
                monthly_rep = rep_cost / alloc_m

                if is_month_view:
                    m_int = _ym_to_int(filter_ym)
                    rep_alloc = round(monthly_rep, 0) if rep_start_int <= m_int <= rep_end_int else 0.0
                    rep_active = rep_start_int <= m_int <= rep_end_int
                    rep_cutoff = min(rep_end_int, m_int)
                elif target_year is not None:
                    y_start = target_year * 12
                    y_end = y_start + 11
                    overlap_start = max(rep_start_int, y_start)
                    overlap_end = min(rep_end_int, y_end)
                    months_in_yr = max(0, overlap_end - overlap_start + 1)
                    rep_alloc = round(monthly_rep * months_in_yr, 0)
                    rep_active = months_in_yr > 0
                    rep_cutoff = min(rep_end_int, y_end)
                else:
                    rep_cutoff = min(rep_end_int, max_active_year * 12 + 11)
                    months_all = max(0, rep_cutoff - rep_start_int + 1)
                    rep_alloc = round(monthly_rep * months_all, 0)
                    rep_active = months_all > 0

                rep_months_acc = max(0, min(alloc_m, rep_cutoff - rep_start_int + 1)) if rep_cutoff >= rep_start_int else 0
                rep_acc = round(monthly_rep * rep_months_acc, 0)
                rep_rem = round(max(0.0, rep_cost - rep_acc), 0)

                ev_copy["loss_vnd"] = 0.0
                ev_copy["gain_vnd"] = 0.0
                ev_copy["allocation_months"] = alloc_m
                ev_copy["repair_date"] = rep_date
                ev_copy["repair_content"] = str(ev.get("repair_content") or ev.get("reason") or "")
                ev_copy["start_ym"] = rep_start_ym
                ev_copy["end_ym"] = _int_to_ym(rep_end_int)
                ev_copy["monthly_amortization_vnd"] = round(monthly_rep, 0)
                ev_copy["allocated_season_vnd"] = rep_alloc
                ev_copy["accumulated_amortized_vnd"] = rep_acc
                ev_copy["remaining_value_vnd"] = rep_rem
                ev_copy["is_active_this_season"] = rep_active
                ev_copy["is_fully_amortized"] = rep_months_acc >= alloc_m

                fa_repair_period += rep_alloc
                repair_cost_by_scope[sc] += rep_alloc
                total_repair_cost_vnd += rep_alloc
                total_repair_orig += rep_cost
                total_repair_remaining += rep_rem

                repair_amortization_schedule.append({
                    "id": ev_copy["id"],
                    "asset_expense_id": aid,
                    "asset_name": fa.get("item_name", ""),
                    "target_scope": sc,
                    "damage_date": ev_date,
                    "repair_date": rep_date,
                    "repair_content": ev_copy["repair_content"],
                    "reason": ev.get("reason", ""),
                    "repair_cost_vnd": rep_cost,
                    "allocation_months": alloc_m,
                    "start_ym": rep_start_ym,
                    "end_ym": _int_to_ym(rep_end_int),
                    "monthly_amortization_vnd": round(monthly_rep, 0),
                    "allocated_season_vnd": rep_alloc,
                    "accumulated_amortized_vnd": rep_acc,
                    "remaining_value_vnd": rep_rem,
                    "months_amortized": rep_months_acc,
                    "is_active_this_season": rep_active,
                    "is_fully_amortized": rep_months_acc >= alloc_m,
                })

            ev_copy["asset_name"] = fa.get("item_name", "")
            ev_copy["target_scope"] = sc
            fa_events_out.append(ev_copy)
            enriched_events_all.append(ev_copy)

        def active_units_in_month(ym: str) -> float:
            # Ngừng trích khấu hao phần hỏng TỪ THÁNG SAU tháng báo hỏng (em < ym)
            dmg = sum(dq for em, dq in damaged_by_month if em < ym)
            return max(0.0, orig_qty - dmg)

        # Khấu hao của kỳ đang xem (tháng / năm / tất cả)
        if is_month_view:
            m_int = _ym_to_int(filter_ym)
            if start_ym_int <= m_int <= end_ym_int:
                act_u = active_units_in_month(filter_ym)
                allocated = round(act_u * monthly_dep_per_unit, 0)
                is_active_period = act_u > 0
            else:
                allocated = 0.0
                is_active_period = False
            cutoff_m_int = min(end_ym_int, m_int)
        elif target_year is not None:
            y_start = target_year * 12
            y_end = y_start + 11
            raw_sum = 0.0
            has_active = False
            for m_int in range(max(start_ym_int, y_start), min(end_ym_int, y_end) + 1):
                act_u = active_units_in_month(_int_to_ym(m_int))
                if act_u > 0:
                    has_active = True
                raw_sum += act_u * monthly_dep_per_unit
            allocated = round(raw_sum, 0)
            is_active_period = has_active
            cutoff_m_int = min(end_ym_int, y_end)
            if str(fa.get("season")) == str(target_year) and not fa.get("source_issue_id"):
                cash_outflow_fa += orig_cost
        else:
            cutoff_m_int = min(end_ym_int, max_active_year * 12 + 11)
            raw_sum = 0.0
            for m_int in range(start_ym_int, cutoff_m_int + 1):
                raw_sum += active_units_in_month(_int_to_ym(m_int)) * monthly_dep_per_unit
            allocated = round(raw_sum, 0)
            is_active_period = cutoff_m_int >= start_ym_int and (orig_qty - damaged_qty_total) > 0
            cash_outflow_fa += orig_cost

        # Lũy kế khấu hao & GTCL cho PHẦN CÒN HOẠT ĐỘNG đến hết kỳ đang xem
        accum_total = 0.0
        if cutoff_m_int >= start_ym_int:
            for m_int in range(start_ym_int, cutoff_m_int + 1):
                accum_total += active_units_in_month(_int_to_ym(m_int)) * monthly_dep_per_unit
        active_qty_end = max(0.0, orig_qty - sum(dq for em, dq in damaged_by_month if em <= _int_to_ym(cutoff_m_int)))
        months_up_to_cutoff = max(0, min(total_months, cutoff_m_int - start_ym_int + 1))
        remaining_active_val = round(
            max(active_qty_end * per_unit_salvage, active_qty_end * (per_unit_orig - monthly_dep_per_unit * months_up_to_cutoff)),
            0,
        )
        years_elapsed = max(0, min(life, (cutoff_m_int // 12) - start_yr + 1)) if cutoff_m_int >= start_ym_int else 0

        # Trạng thái hiển thị: DISPOSED | BROKEN | DONE | ACTIVE
        active_qty_now = max(0.0, orig_qty - damaged_qty_total)
        if active_qty_now <= 1e-9:
            asset_status = "DISPOSED"
            months_remaining = 0
        elif latest_hold_broken_key and latest_hold_broken_key > latest_repair_key:
            asset_status = "BROKEN"
            months_remaining = max(0, total_months - months_up_to_cutoff)
        elif months_up_to_cutoff >= total_months:
            asset_status = "DONE"
            months_remaining = 0
        else:
            asset_status = "ACTIVE"
            months_remaining = max(0, total_months - months_up_to_cutoff)
        depreciated_pct = int(min(100, round((months_up_to_cutoff / total_months) * 100))) if total_months > 0 else 0

        # Lịch khấu hao từng tháng (tối đa 120 tháng để nhẹ payload)
        monthly_schedule = []
        running_acc = 0.0
        sched_len = min(total_months, 120)
        ref_ym = filter_ym if is_month_view else _int_to_ym(cutoff_m_int)
        for idx_m in range(sched_len):
            mi = start_ym_int + idx_m
            ym_s = _int_to_ym(mi)
            act_u_m = active_units_in_month(ym_s)
            ch_m = round(act_u_m * monthly_dep_per_unit, 0)
            running_acc = min(orig_cost - salvage, running_acc + ch_m)
            rem_m = 0.0 if act_u_m <= 1e-9 else round(max(act_u_m * per_unit_salvage, act_u_m * (per_unit_orig - monthly_dep_per_unit * (idx_m + 1))), 0)
            monthly_schedule.append({
                "index": idx_m + 1,
                "ym": ym_s,
                "charge_vnd": ch_m,
                "accumulated_vnd": round(running_acc, 0),
                "remaining_vnd": rem_m,
                "stopped": act_u_m <= 1e-9,
                "is_current": ym_s == ref_ym,
            })

        fa["orig_quantity"] = orig_qty
        fa["damaged_quantity"] = round(damaged_qty_total, 4)
        fa["active_quantity"] = round(active_qty_now, 4)
        fa["asset_status"] = asset_status
        fa["months_depreciated"] = months_up_to_cutoff
        fa["months_remaining"] = months_remaining
        fa["depreciated_pct"] = depreciated_pct
        fa["total_repair_spent_vnd"] = round(total_repair_spent_vnd, 0)
        fa["monthly_schedule"] = monthly_schedule
        fa["annual_depreciation_vnd"] = annual_dep_initial if damaged_qty_total == 0 else round(max(0.0, orig_qty - damaged_qty_total) * monthly_dep_per_unit * 12, 0)
        fa["monthly_depreciation_vnd"] = round(max(0.0, orig_qty - damaged_qty_total) * monthly_dep_per_unit, 0)
        fa["depreciation_start_year"] = start_yr
        fa["depreciation_end_year"] = end_yr
        fa["depreciation_start_ym"] = start_ym_str
        fa["depreciation_end_ym"] = end_ym_str
        fa["useful_life_months"] = total_months
        fa["source_issue_id"] = fa.get("source_issue_id") or ""
        fa["allocated_season_vnd"] = allocated
        fa["accumulated_depreciation_vnd"] = round(accum_total, 0)
        fa["remaining_value_vnd"] = remaining_active_val
        fa["years_elapsed"] = years_elapsed
        fa["is_fully_depreciated"] = years_elapsed >= life or active_qty_end <= 1e-9
        fa["is_active_this_season"] = is_active_period
        fa["damage_loss_period_vnd"] = fa_loss_period
        fa["disposal_gain_period_vnd"] = fa_gain_period
        fa["repair_cost_period_vnd"] = fa_repair_period
        fa["events"] = fa_events_out

        depreciation_by_scope[sc] += allocated
        total_depreciation_vnd += allocated
        total_orig_cost += orig_cost
        total_remaining += remaining_active_val
        depreciation_schedule.append(fa)

    return {
        "schedule": depreciation_schedule,
        "depreciation_by_scope": depreciation_by_scope,
        "damage_loss_by_scope": damage_loss_by_scope,
        "repair_cost_by_scope": repair_cost_by_scope,
        "total_depreciation_vnd": round(total_depreciation_vnd, 0),
        "total_damage_loss_vnd": round(total_damage_loss_vnd, 0),
        "total_repair_cost_vnd": round(total_repair_cost_vnd, 0),
        "total_repair_orig_vnd": round(total_repair_orig, 0),
        "total_repair_remaining_vnd": round(total_repair_remaining, 0),
        "repair_items": sorted(repair_amortization_schedule, key=lambda r: str(r.get("repair_date") or ""), reverse=True),
        "total_disposal_gain_vnd": round(disposal_gain_total, 0),
        "total_original_cost_vnd": round(total_orig_cost, 0),
        "total_remaining_value_vnd": round(total_remaining, 0),
        "cash_outflow_fixed_assets_vnd": round(cash_outflow_fa, 0),
        "events": sorted(enriched_events_all, key=lambda e: str(e.get("event_date") or ""), reverse=True),
    }
