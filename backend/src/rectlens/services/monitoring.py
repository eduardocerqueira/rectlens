"""Monitoring store (SQLite, stdlib): API calls, analyses, agent/LLM calls and logs.

Recording never fails a request: storage errors are swallowed. Without a data directory the
store lives in memory (tests, throwaway runs); ``RECTLENS_DATA_DIR`` makes it persistent.
"""

from __future__ import annotations

import csv
import io
import logging
import sqlite3
import statistics
import threading
import time
from collections import Counter, defaultdict
from collections.abc import Iterator
from contextlib import contextmanager
from contextvars import ContextVar
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

DB_NAME = "rectlens.sqlite"

TABLES: dict[str, tuple[str, ...]] = {
    "requests": ("ts", "client", "method", "path", "status", "duration_ms", "request_id"),
    "analyses": (
        "ts",
        "client",
        "kind",
        "rectangles",
        "pairs",
        "intersection",
        "containment",
        "adjacency",
        "identical",
        "separate",
        "duration_ms",
    ),
    "agents": (
        "ts",
        "client",
        "protocol",
        "operation",
        "vendor",
        "model",
        "input_tokens",
        "output_tokens",
        "duration_ms",
        "ok",
        "error",
        "agreement",
    ),
    "logs": ("ts", "level", "logger", "message"),
}
"""Columns per table (besides ``id``); also the CSV export layout."""

FILTERS: dict[str, tuple[str, ...]] = {
    "requests": ("client", "method", "status"),
    "analyses": ("client", "kind"),
    "agents": ("client", "protocol", "operation", "vendor", "model"),
    "logs": ("level", "logger"),
}

RELATIONS = ("intersection", "containment", "adjacency", "identical", "separate")

_SCHEMA = """
CREATE TABLE IF NOT EXISTS requests (id INTEGER PRIMARY KEY, ts REAL NOT NULL, client TEXT,
  method TEXT, path TEXT, status INTEGER, duration_ms REAL, request_id TEXT);
CREATE TABLE IF NOT EXISTS analyses (id INTEGER PRIMARY KEY, ts REAL NOT NULL, client TEXT,
  kind TEXT, rectangles INTEGER, pairs INTEGER, intersection INTEGER, containment INTEGER,
  adjacency INTEGER, identical INTEGER, separate INTEGER, duration_ms REAL);
CREATE TABLE IF NOT EXISTS agents (id INTEGER PRIMARY KEY, ts REAL NOT NULL, client TEXT,
  protocol TEXT, operation TEXT, vendor TEXT, model TEXT, input_tokens INTEGER,
  output_tokens INTEGER, duration_ms REAL, ok INTEGER, error TEXT, agreement REAL);
CREATE TABLE IF NOT EXISTS logs (id INTEGER PRIMARY KEY, ts REAL NOT NULL, level TEXT,
  logger TEXT, message TEXT);
CREATE INDEX IF NOT EXISTS requests_ts ON requests (ts);
CREATE INDEX IF NOT EXISTS analyses_ts ON analyses (ts);
CREATE INDEX IF NOT EXISTS agents_ts ON agents (ts);
CREATE INDEX IF NOT EXISTS logs_ts ON logs (ts);
"""

current_client: ContextVar[str] = ContextVar("rectlens_client", default="internal")
"""Who triggered the work in progress: ui, cli, mcp, a2a, llm, http…"""


@contextmanager
def client_scope(client: str) -> Iterator[None]:
    token = current_client.set(client)
    try:
        yield
    finally:
        current_client.reset(token)


class MonitoringStore:
    def __init__(self, path: Path | None, max_rows: int = 100_000) -> None:
        if path is not None:
            path.parent.mkdir(parents=True, exist_ok=True)
        self.path = path
        self.max_rows = max_rows
        self._lock = threading.Lock()
        self._inserts = 0
        self._db = sqlite3.connect(
            str(path) if path else ":memory:", check_same_thread=False, isolation_level=None
        )
        self._db.row_factory = sqlite3.Row
        if path is not None:
            self._db.execute("PRAGMA journal_mode=WAL")
        self._db.executescript(_SCHEMA)

    # ------------------------------------------------------------------ writes

    def record(self, table: str, **values: Any) -> None:
        columns = [c for c in TABLES[table] if c != "ts"]
        row = [values.get(c) for c in columns]
        sql = (
            f"INSERT INTO {table} (ts, {', '.join(columns)}) "
            f"VALUES (?, {', '.join('?' * len(columns))})"
        )
        try:
            with self._lock:
                self._db.execute(sql, [values.get("ts", time.time()), *row])
                self._inserts += 1
                if self._inserts % 1000 == 0:
                    self._prune()
        except sqlite3.Error:
            pass  # monitoring must never break the request being monitored

    def _prune(self) -> None:
        for table in TABLES:
            self._db.execute(
                f"DELETE FROM {table} WHERE id <= (SELECT MAX(id) FROM {table}) - ?",
                (self.max_rows,),
            )

    def close(self) -> None:
        with self._lock:
            self._db.close()

    def clear(self) -> None:
        with self._lock:
            for table in TABLES:
                self._db.execute(f"DELETE FROM {table}")

    # ------------------------------------------------------------------ reads

    def _where(
        self, table: str, since: float | None, filters: dict[str, str]
    ) -> tuple[str, list[Any]]:
        clauses: list[str] = []
        params: list[Any] = []
        if since is not None:
            clauses.append("ts >= ?")
            params.append(since)
        for column, value in filters.items():
            if column not in FILTERS[table]:
                raise ValueError(f"cannot filter {table} by {column}")
            clauses.append(f"{column} = ?")
            params.append(value)
        return (" WHERE " + " AND ".join(clauses)) if clauses else "", params

    def rows(
        self,
        table: str,
        *,
        since: float | None = None,
        filters: dict[str, str] | None = None,
        limit: int = 100,
        offset: int = 0,
    ) -> tuple[list[dict[str, Any]], int]:
        """Newest first, with the total count for pagination."""
        where, params = self._where(table, since, filters or {})
        with self._lock:
            total = self._db.execute(f"SELECT COUNT(*) FROM {table}{where}", params).fetchone()[0]
            rows = self._db.execute(
                f"SELECT id, {', '.join(TABLES[table])} FROM {table}{where} "
                "ORDER BY id DESC LIMIT ? OFFSET ?",
                [*params, limit, offset],
            ).fetchall()
        return [dict(r) for r in rows], int(total)

    def oldest(self) -> float | None:
        """Timestamp of the oldest row in any table."""
        union = " UNION ALL ".join(f"SELECT MIN(ts) AS ts FROM {t}" for t in TABLES)
        with self._lock:
            value = self._db.execute(f"SELECT MIN(ts) FROM ({union})").fetchone()[0]
        return float(value) if value is not None else None

    def export_csv(
        self, table: str, *, since: float | None = None, filters: dict[str, str] | None = None
    ) -> str:
        """Oldest first, timestamps as ISO 8601 UTC."""
        rows, _ = self.rows(table, since=since, filters=filters, limit=self.max_rows)
        out = io.StringIO()
        writer = csv.DictWriter(out, fieldnames=["id", *TABLES[table]])
        writer.writeheader()
        for row in reversed(rows):
            writer.writerow(row | {"ts": datetime.fromtimestamp(row["ts"], UTC).isoformat()})
        return out.getvalue()

    def summary(self, *, since: float, buckets: int = 24) -> dict[str, Any]:
        now = time.time()
        width = max((now - since) / buckets, 1.0)
        with self._lock:
            requests = self._db.execute(
                "SELECT ts, client, status, duration_ms FROM requests WHERE ts >= ?", (since,)
            ).fetchall()
            analyses = self._db.execute(
                f"SELECT pairs, {', '.join(RELATIONS)} FROM analyses WHERE ts >= ?",
                (since,),
            ).fetchall()
            agents = self._db.execute(
                "SELECT protocol, input_tokens, output_tokens, ok, agreement FROM agents "
                "WHERE ts >= ?",
                (since,),
            ).fetchall()
            levels = self._db.execute(
                "SELECT level, COUNT(*) AS n FROM logs WHERE ts >= ? GROUP BY level", (since,)
            ).fetchall()

        timeline: dict[int, Counter[str]] = defaultdict(Counter)
        for r in requests:
            timeline[min(int((r["ts"] - since) // width), buckets - 1)][r["client"]] += 1
        durations = sorted(r["duration_ms"] for r in requests)
        agreements = [a["agreement"] for a in agents if a["agreement"] is not None]
        return {
            "window_seconds": round(now - since, 3),
            "requests": {
                "total": len(requests),
                "errors": sum(r["status"] >= 400 for r in requests),
                "p50_ms": statistics.median(durations) if durations else None,
                "p95_ms": durations[int(0.95 * (len(durations) - 1))] if durations else None,
                "by_client": dict(Counter(r["client"] for r in requests)),
            },
            "analyses": {
                "total": len(analyses),
                "pairs": sum(a["pairs"] or 0 for a in analyses),
                "relations": {rel: sum(a[rel] or 0 for a in analyses) for rel in RELATIONS},
            },
            "agents": {
                "total": len(agents),
                "failed": sum(not a["ok"] for a in agents),
                "by_protocol": dict(Counter(a["protocol"] for a in agents)),
                "input_tokens": sum(a["input_tokens"] or 0 for a in agents),
                "output_tokens": sum(a["output_tokens"] or 0 for a in agents),
                "mean_agreement": statistics.fmean(agreements) if agreements else None,
            },
            "logs": {r["level"]: r["n"] for r in levels},
            "timeline": [
                {"start": since + i * width, "by_client": dict(timeline.get(i, {}))}
                for i in range(buckets)
            ],
        }


class StoreLogHandler(logging.Handler):
    """Copies ``rectlens`` log records into the store (honours the logger's level)."""

    def __init__(self, store: MonitoringStore) -> None:
        super().__init__()
        self.store = store

    def emit(self, record: logging.LogRecord) -> None:
        self.store.record(
            "logs",
            ts=record.created,
            level=record.levelname,
            logger=record.name,
            message=record.getMessage(),
        )


# ---------------------------------------------------------------------- process-wide store

_store: MonitoringStore | None = None


def configure(data_dir: Path | None, *, enabled: bool = True) -> MonitoringStore | None:
    """Install the store (one per process; a new app replaces it) and its log handler."""
    global _store  # noqa: PLW0603
    logger = logging.getLogger("rectlens")
    for handler in [h for h in logger.handlers if isinstance(h, StoreLogHandler)]:
        logger.removeHandler(handler)
    if _store is not None:
        _store.close()
    _store = MonitoringStore(data_dir / DB_NAME if data_dir else None) if enabled else None
    if _store is not None:
        logger.addHandler(StoreLogHandler(_store))
    return _store


def get_store() -> MonitoringStore | None:
    return _store


def record(table: str, **values: Any) -> None:
    """Record a row in the active store, tagged with the current client; no-op when off."""
    if _store is not None:
        values.setdefault("client", current_client.get())
        _store.record(table, **values)


@contextmanager
def timed() -> Iterator[dict[str, float]]:
    """``with timed() as t: ...`` then ``t["ms"]`` is the elapsed time."""
    box: dict[str, float] = {}
    start = time.perf_counter()
    try:
        yield box
    finally:
        box["ms"] = (time.perf_counter() - start) * 1000
