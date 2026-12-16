from fastapi.testclient import TestClient

SCENE = [
    {"id": "R1", "x": 0, "y": 0, "width": 20, "height": 20},
    {"id": "R2", "x": 0, "y": 5, "width": 5, "height": 5},
    {"id": "R3", "x": 18, "y": 8, "width": 6, "height": 4},
    {"x": 15, "y": 20, "width": 10, "height": 5},
]


def test_scene_classifies_every_pair(client: TestClient) -> None:
    data = client.post("/api/v1/analyze/scene", json={"rectangles": SCENE}).json()
    assert len(data["pairs"]) == 6
    relations = {(p["a"]["id"], p["b"]["id"]): p["relations"] for p in data["pairs"]}
    assert relations["R1", "R2"] == ["containment", "adjacency"]
    assert relations["R1", "R3"] == ["intersection"]
    assert relations["R1", "R4"] == ["adjacency"]
    assert data["totals"]["separate"] == 3
    summary = {s["id"]: s for s in data["summaries"]}
    assert summary["R1"]["adjacent_to"] == ["R2", "R4"]


def test_scene_rejects_more_than_configured_maximum(client: TestClient) -> None:
    rects = [{"x": i * 10, "y": 0, "width": 5, "height": 5} for i in range(11)]
    response = client.post("/api/v1/analyze/scene", json={"rectangles": rects})
    assert response.status_code == 422
    assert response.json() == {
        "code": "invalid_input",
        "message": "a scene accepts at most 10 rectangles",
        "details": None,
    }


def test_scene_rejects_duplicate_ids(client: TestClient) -> None:
    rects = [{"id": "x", "x": 0, "y": 0, "width": 1, "height": 1}] * 2
    response = client.post("/api/v1/analyze/scene", json={"rectangles": rects})
    assert response.status_code == 422
    assert "unique" in response.json()["message"]
