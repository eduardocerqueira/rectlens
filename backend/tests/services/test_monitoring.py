import csv
import io
import logging
import time
from collections.abc import Iterator
from contextlib import closing
from pathlib import Path

import pytest

from rectlens.services import monitoring
from rectlens.services.monitoring import MonitoringStore, StoreLogHandler


@pytest.fixture
def store() -> Iterator[MonitoringStore]:
    with closing(MonitoringStore(None)) as s:
        yield s


def add_requests(
    store: MonitoringStore, *specs: tuple[str, int, float], ts: float | None = None
) -> None:
    for client, status, ms in specs:
        store.record(
            "requests",
            ts=ts or time.time(),
            client=client,
            method="POST",
            path="/api/v1/analyze",
            status=status,
            duration_ms=ms,
        )


def test_rows_are_newest_first_with_filters_and_paging(store: MonitoringStore) -> None:
    add_requests(store, ("ui", 200, 1), ("cli", 200, 2), ("ui", 422, 3))
    rows, total = store.rows("requests", limit=2)
    assert total == 3
    assert [r["duration_ms"] for r in rows] == [3, 2]
    rows, total = store.rows("requests", filters={"client": "ui"}, offset=1)
    assert (total, [r["status"] for r in rows]) == (2, [200])
    with pytest.raises(ValueError, match="cannot filter"):
        store.rows("requests", filters={"path": "/x"})


def test_window(store: MonitoringStore) -> None:
    add_requests(store, ("ui", 200, 1), ts=time.time() - 7200)
    add_requests(store, ("ui", 200, 1))
    assert store.rows("requests", since=time.time() - 3600)[1] == 1
    oldest = store.oldest()
    assert oldest is not None
    assert oldest < time.time() - 7000


def test_summary(store: MonitoringStore) -> None:
    now = time.time()
    add_requests(store, ("ui", 200, 10), ("ui", 200, 20), ("cli", 500, 30), ts=now - 10)
    store.record(
        "analyses",
        client="ui",
        kind="scene",
        rectangles=3,
        pairs=3,
        containment=1,
        separate=2,
        duration_ms=1,
    )
    store.record(
        "agents",
        protocol="llm",
        operation="vision",
        input_tokens=100,
        output_tokens=10,
        ok=True,
        agreement=0.5,
    )
    store.record("agents", protocol="llm", operation="vision", ok=True, agreement=1.0)
    store.record("agents", protocol="mcp", operation="analyze_scene", ok=False, error="too many")
    store.record("logs", level="ERROR", logger="rectlens", message="boom")

    s = store.summary(since=now - 3600, buckets=12)
    assert s["requests"] == {
        "total": 3,
        "errors": 1,
        "p50_ms": 20,
        "p95_ms": 20,
        "by_client": {"ui": 2, "cli": 1},
    }
    assert s["analyses"]["relations"]["containment"] == 1
    assert s["analyses"]["pairs"] == 3
    assert s["agents"]["by_protocol"] == {"llm": 2, "mcp": 1}
    assert (s["agents"]["failed"], s["agents"]["input_tokens"]) == (1, 100)
    assert s["agents"]["mean_agreement"] == pytest.approx(0.75)
    assert s["logs"] == {"ERROR": 1}
    assert len(s["timeline"]) == 12
    assert s["timeline"][-1]["by_client"] == {"ui": 2, "cli": 1}


def test_empty_summary(store: MonitoringStore) -> None:
    s = store.summary(since=time.time() - 60)
    assert s["requests"]["p95_ms"] is None
    assert s["agents"]["mean_agreement"] is None


def test_export_csv_is_oldest_first(store: MonitoringStore) -> None:
    add_requests(store, ("ui", 200, 1), ("cli", 200, 2))
    rows = list(csv.DictReader(io.StringIO(store.export_csv("requests"))))
    assert [r["client"] for r in rows] == ["ui", "cli"]
    assert list(rows[0])[:3] == ["id", "ts", "client"]


def test_prune_keeps_the_newest_rows() -> None:
    with closing(MonitoringStore(None, max_rows=10)) as store:
        add_requests(store, *[("ui", 200, float(i)) for i in range(1000)])
        rows, total = store.rows("requests", limit=1)
    assert total == 10
    assert rows[0]["duration_ms"] == 999


def test_clear(store: MonitoringStore) -> None:
    add_requests(store, ("ui", 200, 1))
    store.clear()
    assert store.rows("requests")[1] == 0


def test_storage_errors_never_raise(store: MonitoringStore) -> None:
    store._db.close()
    add_requests(store, ("ui", 200, 1))  # swallowed


def test_file_store_persists(tmp_path: Path) -> None:
    path = tmp_path / "nested" / monitoring.DB_NAME
    with closing(MonitoringStore(path)) as first:
        add_requests(first, ("ui", 200, 1))
    with closing(MonitoringStore(path)) as second:
        assert second.rows("requests")[1] == 1


def test_log_handler_and_configure(tmp_path: Path) -> None:
    store = monitoring.configure(tmp_path)
    assert store is not None
    assert store.path == tmp_path / monitoring.DB_NAME
    logger = logging.getLogger("rectlens.test")
    logger.error("disk %s", "full")
    rows, _ = store.rows("logs")
    assert (rows[0]["level"], rows[0]["message"]) == ("ERROR", "disk full")

    monitoring.configure(None)  # replaces the handler instead of stacking a second one
    handlers = [h for h in logging.getLogger("rectlens").handlers if isinstance(h, StoreLogHandler)]
    assert len(handlers) == 1

    assert monitoring.configure(None, enabled=False) is None
    monitoring.record("requests", method="GET")  # no-op without a store
    assert monitoring.get_store() is None


def test_record_tags_the_current_client() -> None:
    store = monitoring.configure(None)
    assert store is not None
    with monitoring.client_scope("cli"):
        monitoring.record("analyses", kind="pair", rectangles=2, pairs=1, duration_ms=1)
    monitoring.record("analyses", kind="pair", rectangles=2, pairs=1, duration_ms=1)
    rows, _ = store.rows("analyses")
    assert [r["client"] for r in rows] == ["internal", "cli"]
