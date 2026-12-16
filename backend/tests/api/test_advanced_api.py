import base64
from typing import Any

import pytest
from fastapi.testclient import TestClient
from pydantic_ai.messages import ModelMessage, ModelResponse, ToolCallPart
from pydantic_ai.models.function import AgentInfo, FunctionModel

from rectlens.api.app import create_app
from rectlens.api.routes.advanced import MAX_IMAGE_BYTES, get_model_factory
from rectlens.config import Settings, Vendor
from rectlens.services import llm

KEY = "sk-test-do-not-leak"
PNG = "data:image/png;base64," + base64.b64encode(b"\x89PNG fake").decode()
RECTS = [
    {"id": "R1", "x": 0, "y": 0, "width": 100, "height": 100},
    {"id": "R2", "x": 100, "y": 0, "width": 100, "height": 100},
]
VERDICT = {
    "pairs": [{"a": "R1", "b": "R2", "relations": ["adjacency"], "adjacency_kind": "proper"}]
}
REPLY = {
    "message": "Removed R2.",
    "actions": [{"op": "delete", "id": "R2"}],
}
configs: list[llm.LLMConfig] = []


def responder(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
    schema = info.output_tools[0].parameters_json_schema
    output = VERDICT if "pairs" in schema.get("properties", {}) else REPLY
    return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, output)])


def fake_factory(config: llm.LLMConfig) -> FunctionModel:
    configs.append(config)
    return FunctionModel(responder)


def make_client(**settings: Any) -> TestClient:
    base = {"max_scene_rectangles": 10, "llm_api_key": None, "llm_model": None}
    app = create_app(Settings.model_validate(base | settings))
    app.dependency_overrides[get_model_factory] = lambda: fake_factory
    return TestClient(app, raise_server_exceptions=False)


@pytest.fixture
def client() -> TestClient:
    configs.clear()
    return make_client()


def test_info_advertises_advanced_mode(client: TestClient) -> None:
    info = client.get("/api/v1/info").json()
    assert info["modes"] == ["basic", "advanced"]
    assert info["server_llm"] is False


def test_vendors(client: TestClient) -> None:
    vendors = {v["vendor"]: v for v in client.get("/api/v1/advanced/vendors").json()}
    assert set(vendors) == {v.value for v in Vendor}
    assert vendors["anthropic"]["default_model"] == "claude-opus-5-5"
    assert vendors["openai-compatible"]["needs_base_url"] is True
    assert not any(v["server_configured"] for v in vendors.values())


def test_vision(client: TestClient) -> None:
    response = client.post(
        "/api/v1/advanced/vision",
        json={"llm": {"vendor": "anthropic"}, "rectangles": RECTS, "image": PNG},
        headers={"X-LLM-API-Key": KEY},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["agreement"]["score"] == 1.0
    assert body["engine"]["pairs"][0]["relations"] == ["adjacency"]
    assert body["usage"]["model"] == "claude-opus-5-5"
    assert configs[0].api_key is not None
    assert configs[0].api_key.get_secret_value() == KEY
    assert KEY not in response.text


def test_chat(client: TestClient) -> None:
    response = client.post(
        "/api/v1/advanced/chat",
        json={
            "llm": {"vendor": "openai", "model": "gpt-x"},
            "message": "remove R2",
            "rectangles": RECTS,
            "history": [{"role": "user", "content": "hi"}],
        },
        headers={"X-LLM-API-Key": KEY},
    )
    assert response.status_code == 200, response.text
    body = response.json()
    assert body["message"] == "Removed R2."
    assert [r["id"] for r in body["rectangles"]] == ["R1"]
    assert configs[0].vendor is Vendor.OPENAI


def test_server_key_is_used_when_the_browser_sends_none() -> None:
    client = make_client(llm_api_key="server-key")
    assert client.get("/api/v1/info").json()["server_llm"] is True
    response = client.post("/api/v1/advanced/chat", json={"message": "hi"})
    assert response.status_code == 200, response.text
    assert configs[-1].api_key is not None
    assert configs[-1].api_key.get_secret_value() == "server-key"


@pytest.mark.parametrize(
    ("body", "headers", "status", "code"),
    [
        ({"message": "hi"}, {}, 400, "llm_api_key_required"),
        (
            {"message": "hi", "llm": {"vendor": "openai-compatible", "model": "llama"}},
            {},
            400,
            "llm_base_url_required",
        ),
        ({"message": ""}, {"X-LLM-API-Key": KEY}, 422, "validation_error"),
        ({"message": "hi", "rectangles": RECTS * 6}, {"X-LLM-API-Key": KEY}, 422, "invalid_input"),
    ],
)
def test_chat_errors(
    client: TestClient, body: dict[str, Any], headers: dict[str, str], status: int, code: str
) -> None:
    response = client.post("/api/v1/advanced/chat", json=body, headers=headers)
    assert (response.status_code, response.json()["code"]) == (status, code)
    assert KEY not in response.text


@pytest.mark.parametrize(
    ("image", "message"),
    [
        ("http://example.com/x.png", "data URL"),
        ("data:image/png;base64,???", "base64"),
        (
            "data:image/png;base64," + base64.b64encode(b"0" * (MAX_IMAGE_BYTES + 1)).decode(),
            "larger",
        ),
    ],
)
def test_vision_rejects_bad_images(client: TestClient, image: str, message: str) -> None:
    response = client.post(
        "/api/v1/advanced/vision",
        json={"rectangles": RECTS, "image": image},
        headers={"X-LLM-API-Key": KEY},
    )
    assert response.status_code == 422
    assert message in response.json()["message"]


def test_custom_base_url_can_be_disabled() -> None:
    client = make_client(llm_allow_custom_base_url=False)
    response = client.post(
        "/api/v1/advanced/chat",
        json={
            "message": "hi",
            "llm": {"vendor": "openai-compatible", "model": "m", "base_url": "http://10.0.0.1"},
        },
    )
    assert (response.status_code, response.json()["code"]) == (400, "llm_base_url_forbidden")
