import pytest
from fastapi.testclient import TestClient

from rectlens import __version__
from rectlens.api.app import create_app
from rectlens.config import Settings


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app(Settings()))


def test_health(client: TestClient) -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "version": __version__}


def test_analyze_pair(client: TestClient) -> None:
    body = {
        "a": {"id": "A", "x": 0, "y": 0, "width": 14, "height": 10},
        "b": {"id": "B", "x": 0, "y": 3, "width": 4, "height": 4},
    }
    data = client.post("/api/v1/analyze", json=body).json()
    assert data["relations"] == ["containment", "adjacency"]
    assert data["containment"] == {"contains": True, "container": "a"}
    assert data["adjacency"]["kind"] == "sub-line"
    assert data["adjacency"]["shared"][0]["segment"] == {
        "start": {"x": 0, "y": 3},
        "end": {"x": 0, "y": 7},
    }


def test_analyze_returns_intersection_points(client: TestClient) -> None:
    body = {
        "a": {"x": 0, "y": 0, "width": 14, "height": 10},
        "b": {"x": 12, "y": 4, "width": 7, "height": 2},
    }
    data = client.post("/api/v1/analyze", json=body).json()
    assert data["intersection"] == {
        "intersects": True,
        "points": [{"x": 14, "y": 4}, {"x": 14, "y": 6}],
    }


@pytest.mark.parametrize("width", [0, -1])
def test_analyze_rejects_invalid_rectangles(client: TestClient, width: float) -> None:
    body = {
        "a": {"x": 0, "y": 0, "width": width, "height": 1},
        "b": {"x": 0, "y": 0, "width": 1, "height": 1},
    }
    assert client.post("/api/v1/analyze", json=body).status_code == 422


def test_swagger_is_served(client: TestClient) -> None:
    assert client.get("/docs").status_code == 200
    assert client.get("/openapi.json").json()["info"]["version"] == __version__
