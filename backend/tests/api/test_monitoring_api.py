import csv
import io

import pytest
from fastapi.testclient import TestClient

from rectlens.api.app import create_app
from rectlens.config import Settings

PAIR = {
    "a": {"x": 0, "y": 0, "width": 10, "height": 10},
    "b": {"x": 10, "y": 0, "width": 10, "height": 10},
}
SCENE = {
    "rectangles": [
        {"x": 0, "y": 0, "width": 20, "height": 20},
        {"x": 5, "y": 5, "width": 5, "height": 5},
    ]
}


@pytest.fixture
def monitored() -> TestClient:
    app = create_app(Settings(log_level="INFO", data_dir=None, llm_api_key=None))
    client = TestClient(app, raise_server_exceptions=False)
    client.post("/api/v1/analyze", json=PAIR, headers={"X-RectLens-Client": "ui"})
    client.post("/api/v1/analyze/scene", json=SCENE, headers={"X-RectLens-Client": "cli"})
    client.post("/api/v1/analyze", json={"a": {}}, headers={"X-RectLens-Client": "ui"})
    client.get("/")  # not an API call: not recorded
    return client


def test_summary(monitored: TestClient) -> None:
    summary = monitored.get("/api/v1/monitoring/summary?window=1h").json()
    assert summary["requests"]["total"] == 3
    assert summary["requests"]["errors"] == 1
    assert summary["requests"]["by_client"] == {"ui": 2, "cli": 1}
    assert summary["analyses"]["relations"]["adjacency"] == 1
    assert summary["analyses"]["relations"]["containment"] == 1
    assert summary["logs"]["INFO"] >= 3
    assert sum(sum(b["by_client"].values()) for b in summary["timeline"]) == 3


def test_logs_are_kept_at_info_while_the_console_stays_at_error() -> None:
    client = TestClient(create_app(Settings(data_dir=None, llm_api_key=None)))
    client.post("/api/v1/analyze", json=PAIR)
    client.get("/api/v1/health")
    assert client.get("/api/v1/settings/log-level").json()["level"] == "ERROR"
    logs = client.get("/api/v1/monitoring/logs?level=INFO").json()
    assert any("POST /api/v1/analyze -> 200" in r["message"] for r in logs["items"])
    paths = [r["path"] for r in client.get("/api/v1/monitoring/requests").json()["items"]]
    assert paths == ["/api/v1/settings/log-level", "/api/v1/analyze"]  # newest first


@pytest.mark.parametrize(
    ("window", "seconds"),
    [("5m", 300), ("15m", 900), ("1h", 3600), ("24h", 86_400), ("7d", 604_800)],
)
def test_summary_windows(monitored: TestClient, window: str, seconds: int) -> None:
    summary = monitored.get(f"/api/v1/monitoring/summary?window={window}").json()
    assert summary["window_seconds"] == pytest.approx(seconds, abs=1)
    assert summary["requests"]["total"] == 3


def test_monitoring_calls_are_not_recorded(monitored: TestClient) -> None:
    monitored.get("/api/v1/monitoring/requests")
    page = monitored.get("/api/v1/monitoring/requests").json()
    assert page["total"] == 3
    assert not any(r["path"].startswith("/api/v1/monitoring") for r in page["items"])


@pytest.mark.parametrize(
    ("table", "query", "total"),
    [
        ("requests", "client=ui", 2),
        ("requests", "status=422", 1),
        ("analyses", "client=cli", 1),
        ("analyses", "kind=pair", 1),
        ("logs", "level=INFO", 3),
        ("agents", "protocol=mcp", 0),
    ],
)
def test_tables(monitored: TestClient, table: str, query: str, total: int) -> None:
    page = monitored.get(f"/api/v1/monitoring/{table}?{query}&window=all").json()
    assert page["total"] >= total if table == "logs" else page["total"] == total


def test_paging(monitored: TestClient) -> None:
    page = monitored.get("/api/v1/monitoring/requests?limit=1&offset=1").json()
    assert (page["total"], len(page["items"])) == (3, 1)
    assert page["items"][0]["client"] == "cli"


def test_export_csv(monitored: TestClient) -> None:
    response = monitored.get("/api/v1/monitoring/export/analyses.csv")
    assert response.headers["content-type"].startswith("text/csv")
    assert 'filename="rectlens-analyses.csv"' in response.headers["content-disposition"]
    rows = list(csv.DictReader(io.StringIO(response.text)))
    assert [r["kind"] for r in rows] == ["pair", "scene"]
    assert rows[0]["ts"].endswith("+00:00")


def test_export_csv_filters(monitored: TestClient) -> None:
    response = monitored.get("/api/v1/monitoring/export/analyses.csv?kind=scene")
    assert [r["kind"] for r in csv.DictReader(io.StringIO(response.text))] == ["scene"]
    response = monitored.get("/api/v1/monitoring/export/analyses.csv?level=INFO")
    assert response.status_code == 422
    assert "cannot filter analyses by level" in response.json()["message"]


def test_clear(monitored: TestClient) -> None:
    assert monitored.delete("/api/v1/monitoring/data").status_code == 204
    assert monitored.get("/api/v1/monitoring/requests").json()["total"] == 0


def test_disabled() -> None:
    client = TestClient(create_app(Settings(monitoring_enabled=False)))
    response = client.get("/api/v1/monitoring/summary")
    assert response.status_code == 503
    assert client.post("/api/v1/analyze", json=PAIR).status_code == 200
