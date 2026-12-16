import logging

import pytest
from fastapi.testclient import TestClient

from rectlens import __version__
from rectlens.api.middleware import CLIENT_HEADER, REQUEST_ID_HEADER


def test_info(client: TestClient) -> None:
    data = client.get("/api/v1/info").json()
    assert data["version"] == __version__
    assert data["modes"] == ["basic", "advanced"]
    assert data["max_scene_rectangles"] == 10
    assert data["links"]["swagger"] == "/docs"


def test_log_level_defaults_to_error_and_can_be_switched(client: TestClient) -> None:
    assert client.get("/api/v1/settings/log-level").json() == {"level": "ERROR"}
    assert client.put("/api/v1/settings/log-level", json={"level": "DEBUG"}).status_code == 200
    assert client.get("/api/v1/settings/log-level").json() == {"level": "DEBUG"}
    assert client.put("/api/v1/settings/log-level", json={"level": "LOUD"}).status_code == 422


def test_requests_are_logged_with_client_and_id(
    client: TestClient, caplog: pytest.LogCaptureFixture
) -> None:
    client.put("/api/v1/settings/log-level", json={"level": "INFO"})
    logging.getLogger("rectlens").propagate = True
    with caplog.at_level(logging.INFO, logger="rectlens.api.requests"):
        response = client.get(
            "/api/v1/health", headers={CLIENT_HEADER: "cli", REQUEST_ID_HEADER: "abc"}
        )
    assert response.headers[REQUEST_ID_HEADER] == "abc"
    assert "GET /api/v1/health -> 200" in caplog.text
    assert "client=cli id=abc" in caplog.text


def test_generate(client: TestClient) -> None:
    body = {"count": 4, "scenario": "adjacency", "seed": 3}
    data = client.post("/api/v1/rectangles/generate", json=body).json()
    assert [r["id"] for r in data["rectangles"]] == ["R1", "R2", "R3", "R4"]


def test_generate_validates_count(client: TestClient) -> None:
    assert client.post("/api/v1/rectangles/generate", json={"count": 0}).status_code == 422


def test_unknown_route_uses_error_model(client: TestClient) -> None:
    response = client.get("/api/v1/nope")
    assert response.status_code == 404
    assert response.json()["code"] == "http_error"
