from typing import Any

import pytest
from fastapi.testclient import TestClient

from rectlens.services.monitoring import get_store

HEADERS = {"accept": "application/json, text/event-stream"}
CROSSING = [{"x": 0, "y": 0, "width": 14, "height": 10}, {"x": 12, "y": 4, "width": 7, "height": 2}]


def rpc(client: TestClient, method: str, params: dict[str, Any] | None = None) -> Any:
    body = {"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}}
    response = client.post("/mcp", json=body, headers=HEADERS)
    assert response.status_code == 200, response.text
    return response.json()["result"]


def call(client: TestClient, tool: str, **arguments: Any) -> Any:
    return rpc(client, "tools/call", {"name": tool, "arguments": arguments})


def test_initialize_advertises_instructions(agent_client: TestClient) -> None:
    result = rpc(
        agent_client,
        "initialize",
        {
            "protocolVersion": "2025-11-25",
            "capabilities": {},
            "clientInfo": {"name": "t", "version": "0"},
        },
    )
    assert result["serverInfo"]["name"] == "rectlens"
    assert "multi-label" in result["instructions"]


def test_lists_read_only_tools(agent_client: TestClient) -> None:
    tools = {t["name"]: t for t in rpc(agent_client, "tools/list")["tools"]}
    assert set(tools) == {"analyze_pair", "analyze_scene", "describe_scene", "generate_rectangles"}
    assert tools["analyze_scene"]["annotations"]["readOnlyHint"] is True


def test_analyze_pair_returns_structured_content(agent_client: TestClient) -> None:
    result = call(agent_client, "analyze_pair", a=CROSSING[0], b=CROSSING[1])
    assert result["structuredContent"]["relations"] == ["intersection"]


def test_analyze_scene_and_describe(agent_client: TestClient) -> None:
    scene = call(agent_client, "analyze_scene", rectangles=CROSSING)["structuredContent"]
    assert scene["totals"]["intersection"] == 1
    text = call(agent_client, "describe_scene", rectangles=CROSSING)["content"][0]["text"]
    assert "R1–R2: intersection; sides cross at (14, 4) (14, 6)" in text


def test_generate(agent_client: TestClient) -> None:
    result = call(agent_client, "generate_rectangles", count=3, scenario="adjacency", seed=1)
    assert len(result["structuredContent"]["rectangles"]) == 3


def test_limits_are_shared_with_rest(agent_client: TestClient) -> None:
    rects = [{"x": i * 10, "y": 0, "width": 5, "height": 5} for i in range(11)]
    result = call(agent_client, "analyze_scene", rectangles=rects)
    assert result["isError"] is True
    assert "at most 10" in result["content"][0]["text"]


def test_definitions_resource(agent_client: TestClient) -> None:
    result = rpc(agent_client, "resources/read", {"uri": "rectlens://definitions"})
    assert "sub-line" in result["contents"][0]["text"]


@pytest.mark.parametrize("host", ["evil.example:8000", "testserver"])
def test_dns_rebinding_protection(agent_client: TestClient, host: str) -> None:
    response = agent_client.post("/mcp", json={}, headers={**HEADERS, "host": host})
    assert response.status_code == 421


def test_tool_calls_are_monitored(agent_client: TestClient) -> None:
    call(agent_client, "analyze_scene", rectangles=CROSSING)
    rpc(
        agent_client,
        "tools/call",
        {"name": "analyze_scene", "arguments": {"rectangles": CROSSING * 6}},
    )
    bad = {"x": 0, "y": 0, "width": -9876, "height": 1}
    rpc(agent_client, "tools/call", {"name": "analyze_pair", "arguments": {"a": bad, "b": bad}})
    rpc(agent_client, "tools/call", {"name": "no_such_tool", "arguments": {}})
    store = get_store()
    assert store is not None
    agents, _ = store.rows("agents", filters={"protocol": "mcp"})
    assert [(a["operation"], a["ok"]) for a in agents] == [
        ("no_such_tool", 0),
        ("analyze_pair", 0),
        ("analyze_scene", 0),
        ("analyze_scene", 1),
    ]
    assert "no_such_tool" in agents[0]["error"]
    # Rejected arguments are named, their values are not kept.
    assert agents[1]["error"] == "invalid arguments: a.width, b.width"
    assert "at most 10" in agents[2]["error"]
    analyses, _ = store.rows("analyses")
    assert analyses[0]["client"] == "mcp"
    requests, _ = store.rows("requests", filters={"client": "mcp"})
    assert len(requests) == 4
