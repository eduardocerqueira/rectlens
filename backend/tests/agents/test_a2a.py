from typing import Any

import pytest
from fastapi.testclient import TestClient

from rectlens.agents.a2a_server import HELP, respond
from rectlens.config import Settings


def send(client: TestClient, *parts: dict[str, Any]) -> list[dict[str, Any]]:
    body = {
        "jsonrpc": "2.0",
        "id": "1",
        "method": "SendMessage",
        "params": {"message": {"messageId": "m1", "role": "ROLE_USER", "parts": list(parts)}},
    }
    response = client.post("/a2a", json=body, headers={"A2A-Version": "1.0"})
    assert response.status_code == 200, response.text
    parts_out: list[dict[str, Any]] = response.json()["result"]["message"]["parts"]
    return parts_out


def test_agent_card(agent_client: TestClient) -> None:
    card = agent_client.get("/.well-known/agent-card.json").json()
    assert card["name"] == "rectlens"
    assert card["supportedInterfaces"][0]["url"] == "http://127.0.0.1:8000/a2a"
    assert {s["id"] for s in card["skills"]} == {"analyze_scene", "generate_scene"}


def test_text_request_classifies_every_pair(agent_client: TestClient) -> None:
    text, data = send(agent_client, {"text": "A=0,0,20,20 B=0,5,5,5 C=18,8,6,4"})
    assert "A–B: containment, adjacency (sub-line); A contains B" in text["text"]
    assert "A–C: intersection" in text["text"]
    assert len(data["data"]["pairs"]) == 3


def test_data_request_scene(agent_client: TestClient) -> None:
    rects = [
        {"id": "L", "x": 0, "y": 0, "width": 10, "height": 10},
        {"id": "R", "x": 10, "y": 0, "width": 5, "height": 5},
    ]
    text, data = send(agent_client, {"data": {"rectangles": rects}})
    assert "L–R: adjacency (sub-line)" in text["text"]
    assert data["data"]["summaries"][0]["adjacent_to"] == ["R"]


def test_data_request_pair(agent_client: TestClient) -> None:
    pair = {
        "a": {"x": 0, "y": 0, "width": 10, "height": 10},
        "b": {"x": 0, "y": 0, "width": 10, "height": 10},
    }
    text, data = send(agent_client, {"data": pair})
    assert "identical" in text["text"]
    assert data["data"]["adjacency"]["kind"] == "proper"


def test_generate_request(agent_client: TestClient) -> None:
    text, _ = send(agent_client, {"text": "please generate 4 adjacency"})
    assert text["text"].startswith("4 rectangles, 6 pairs")


def test_unknown_request_gets_help(agent_client: TestClient) -> None:
    (text,) = send(agent_client, {"text": "hello"})
    assert text["text"] == HELP


def test_invalid_request_is_explained(agent_client: TestClient) -> None:
    (text,) = send(
        agent_client, {"data": {"rectangles": [{"x": 0, "y": 0, "width": -1, "height": 1}]}}
    )
    assert text["text"].startswith("Invalid request")


@pytest.mark.parametrize(
    ("text", "count"),
    [("0,0,1,1 5,5,1,1", 2), ("(0, 0, 1, 1) and (5.5, 5, 1, 1)", 2), ("A: 0,0,1,1", 1)],
)
def test_text_parsing(text: str, count: int) -> None:
    _, data = respond([], text, Settings())
    if count < 2:
        assert data is None
    else:
        assert data is not None
        assert len(data["rectangles"]) == count
