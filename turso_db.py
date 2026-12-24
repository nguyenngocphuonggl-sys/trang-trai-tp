# -*- coding: utf-8 -*-
"""
Turso (libSQL) Hrana HTTP v2 Adapter — Pure Python stdlib (KHÔNG cần biên dịch C trên Render Free!).
Cung cấp giao diện giống hệt sqlite3 (Connection / Cursor / Row) để app.py chạy song song:
- Không có TURSO_DATABASE_URL -> dùng data/farm_management.db (local SQLite)
- Có TURSO_DATABASE_URL + TURSO_AUTH_TOKEN -> dùng Turso Cloud SQLite 24/7 (không mất dữ liệu!)
"""

from __future__ import annotations

import base64
import json
import urllib.error
import urllib.request
from typing import Any, Dict, Iterable, List, Optional, Sequence, Tuple


def normalize_turso_pipeline_url(raw_url: str) -> str:
    u = (raw_url or "").strip().rstrip("/")
    if u.startswith("libsql://"):
        u = "https://" + u[len("libsql://"):]
    elif u.startswith("wss://"):
        u = "https://" + u[len("wss://"):]
    elif u.startswith("ws://"):
        u = "http://" + u[len("ws://"):]
    if u.endswith("/v2/pipeline"):
        return u
    return f"{u}/v2/pipeline"


def _encode_arg(val: Any) -> Dict[str, Any]:
    if val is None:
        return {"type": "null"}
    if isinstance(val, bool):
        return {"type": "integer", "value": "1" if val else "0"}
    if isinstance(val, int):
        return {"type": "integer", "value": str(val)}
    if isinstance(val, float):
        return {"type": "float", "value": val}
    if isinstance(val, (bytes, bytearray)):
        return {"type": "blob", "base64": base64.b64encode(bytes(val)).decode("ascii")}
    return {"type": "text", "value": str(val)}


def _decode_cell(cell: Dict[str, Any]) -> Any:
    ctype = cell.get("type")
    if ctype == "null" or ctype is None:
        return None
    if ctype == "integer":
        return int(cell.get("value", 0))
    if ctype == "float":
        return float(cell.get("value", 0.0))
    if ctype == "blob":
        return base64.b64decode(cell.get("base64", ""))
    return cell.get("value", "")


def _split_sql_script(script: str) -> List[str]:
    """Tách script SQL nhiều câu lệnh tôn trọng chuỗi '...' và comment -- ..."""
    stmts: List[str] = []
    buf: List[str] = []
    in_single = False
    i = 0
    n = len(script)
    while i < n:
        ch = script[i]
        if not in_single and ch == "-" and i + 1 < n and script[i + 1] == "-":
            while i < n and script[i] != "\n":
                i += 1
            continue
        if ch == "'":
            buf.append(ch)
            if in_single and i + 1 < n and script[i + 1] == "'":
                buf.append("'")
                i += 2
                continue
            in_single = not in_single
            i += 1
            continue
        if ch == ";" and not in_single:
            stmt = "".join(buf).strip()
            if stmt:
                stmts.append(stmt)
            buf = []
            i += 1
            continue
        buf.append(ch)
        i += 1
    tail = "".join(buf).strip()
    if tail:
        stmts.append(tail)
    return stmts


class TursoRow:
    """Tương thích sqlite3.Row: truy cập bằng row['ten_cot'], row[0], dict(row), row.keys()."""

    __slots__ = ("_cols", "_vals", "_map")

    def __init__(self, cols: List[str], vals: List[Any]):
        self._cols = cols
        self._vals = vals
        self._map = {c: v for c, v in zip(cols, vals)}

    def __getitem__(self, key: Any) -> Any:
        if isinstance(key, (int, slice)):
            return self._vals[key]
        return self._map[key]

    def keys(self) -> List[str]:
        return list(self._cols)

    def get(self, key: str, default: Any = None) -> Any:
        return self._map.get(key, default)

    def __iter__(self):
        return iter(self._vals)

    def __len__(self) -> int:
        return len(self._vals)

    def __repr__(self) -> str:
        return f"TursoRow({self._map!r})"


class TursoCursor:
    def __init__(self, rows: List[TursoRow], lastrowid: Optional[int] = None, rowcount: int = -1):
        self._rows = rows
        self._idx = 0
        self.lastrowid = lastrowid
        self.rowcount = rowcount

    def fetchone(self) -> Optional[TursoRow]:
        if self._idx >= len(self._rows):
            return None
        r = self._rows[self._idx]
        self._idx += 1
        return r

    def fetchall(self) -> List[TursoRow]:
        res = self._rows[self._idx:]
        self._idx = len(self._rows)
        return res

    def fetchmany(self, size: int = 1) -> List[TursoRow]:
        res = self._rows[self._idx:self._idx + size]
        self._idx += len(res)
        return res

    def __iter__(self):
        return iter(self._rows[self._idx:])


class TursoError(RuntimeError):
    pass


class TursoConnection:
    def __init__(self, url: str, auth_token: str, timeout: float = 20.0):
        self.pipeline_url = normalize_turso_pipeline_url(url)
        self.auth_token = (auth_token or "").strip()
        self.timeout = timeout
        self.row_factory: Any = None
        self._baton: Optional[str] = None
        self._closed = False
        self._in_tx = False

    def _send(self, requests: List[Dict[str, Any]]) -> Dict[str, Any]:
        body: Dict[str, Any] = {"requests": requests}
        if self._baton:
            body["baton"] = self._baton
        data = json.dumps(body).encode("utf-8")
        headers = {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {self.auth_token}",
        }
        req = urllib.request.Request(self.pipeline_url, data=data, headers=headers, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                parsed = json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            err_body = exc.read().decode("utf-8", errors="ignore")
            raise TursoError(f"Turso HTTP {exc.code}: {err_body[:400]}") from exc
        except Exception as exc:
            raise TursoError(f"Lỗi kết nối Turso: {exc}") from exc

        if "baton" in parsed:
            self._baton = parsed["baton"]
        results = parsed.get("results", [])
        for r in results:
            if r.get("type") == "error":
                msg = (r.get("error") or {}).get("message") or str(r)
                raise TursoError(f"Turso SQL error: {msg}")
        return parsed

    def _ensure_tx(self, sql: str) -> None:
        upper = sql.strip().upper()
        if self._in_tx:
            return
        if upper.startswith(("INSERT", "UPDATE", "DELETE", "REPLACE")):
            self._send([{"type": "execute", "stmt": {"sql": "BEGIN"}}])
            self._in_tx = True

    def execute(self, sql: str, params: Sequence[Any] = ()) -> TursoCursor:
        if self._closed:
            raise TursoError("Kết nối Turso đã đóng.")
        self._ensure_tx(sql)
        stmt: Dict[str, Any] = {"sql": sql}
        if params:
            stmt["args"] = [_encode_arg(p) for p in params]
        parsed = self._send([{"type": "execute", "stmt": stmt}])
        res = parsed["results"][0]["response"]["result"]
        cols = [c.get("name", f"col_{i}") for i, c in enumerate(res.get("cols", []))]
        raw_rows = res.get("rows", [])
        rows = [TursoRow(cols, [_decode_cell(cell) for cell in r]) for r in raw_rows]
        last_id = res.get("last_insert_rowid")
        lastrowid = int(last_id) if last_id is not None else None
        affected = int(res.get("affected_row_count", -1))
        return TursoCursor(rows, lastrowid=lastrowid, rowcount=affected)

    def executemany(self, sql: str, seq_of_params: Iterable[Sequence[Any]]) -> TursoCursor:
        batch = list(seq_of_params)
        if not batch:
            return TursoCursor([], rowcount=0)
        self._ensure_tx(sql)
        reqs = [{"type": "execute", "stmt": {"sql": sql, "args": [_encode_arg(p) for p in params]}} for params in batch]
        # Chia gói 80 câu để tránh payload quá lớn
        total_affected = 0
        for i in range(0, len(reqs), 80):
            parsed = self._send(reqs[i:i + 80])
            for r in parsed["results"]:
                total_affected += int(r["response"]["result"].get("affected_row_count", 0))
        return TursoCursor([], rowcount=total_affected)

    def executescript(self, script: str) -> TursoCursor:
        stmts = _split_sql_script(script)
        if not stmts:
            return TursoCursor([])
        reqs = [{"type": "execute", "stmt": {"sql": s}} for s in stmts]
        for i in range(0, len(reqs), 40):
            self._send(reqs[i:i + 40])
        return TursoCursor([])

    def commit(self) -> None:
        if self._in_tx and not self._closed:
            try:
                self._send([{"type": "execute", "stmt": {"sql": "COMMIT"}}])
            finally:
                self._in_tx = False

    def rollback(self) -> None:
        if self._in_tx and not self._closed:
            try:
                self._send([{"type": "execute", "stmt": {"sql": "ROLLBACK"}}])
            except Exception:
                pass
            finally:
                self._in_tx = False

    def close(self) -> None:
        if self._closed:
            return
        try:
            if self._baton:
                self._send([{"type": "close"}])
        except Exception:
            pass
        finally:
            self._baton = None
            self._in_tx = False
            self._closed = True

    def __enter__(self) -> "TursoConnection":
        return self

    def __exit__(self, exc_type, exc, tb) -> None:
        if exc_type is not None:
            self.rollback()
        else:
            self.commit()
        self.close()


def connect_turso(url: str, auth_token: str, timeout: float = 20.0) -> TursoConnection:
    return TursoConnection(url=url, auth_token=auth_token, timeout=timeout)
