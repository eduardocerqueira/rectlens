"""Advanced mode with pydantic-ai's FunctionModel: no network, deterministic model turns."""

from collections.abc import Callable
from typing import Any

import pytest
from pydantic import SecretStr
from pydantic_ai import BinaryContent
from pydantic_ai.exceptions import (
    ModelAuthenticationError,
    ModelConnectionError,
    ModelHTTPError,
    ModelNotFoundError,
    ModelRateLimitError,
    ModelRequestRejectedError,
    ModelServerError,
    UnexpectedModelBehavior,
)
from pydantic_ai.messages import (
    ModelMessage,
    ModelRequest,
    ModelResponse,
    ToolCallPart,
    ToolReturnPart,
    UserPromptPart,
)
from pydantic_ai.models.anthropic import AnthropicModel
from pydantic_ai.models.function import AgentInfo, FunctionModel
from pydantic_ai.models.google import GoogleModel
from pydantic_ai.models.openai import OpenAIChatModel

from rectlens.api.schemas import RectangleIn
from rectlens.config import Settings, Vendor
from rectlens.core import AdjacencyKind, Relation
from rectlens.services import analysis, llm, monitoring

pytestmark = pytest.mark.anyio

R1 = RectangleIn(id="R1", x=0, y=0, width=100, height=100)
R2 = RectangleIn(id="R2", x=0, y=20, width=40, height=40)  # inside R1, touching its left side
R3 = RectangleIn(id="R3", x=300, y=0, width=50, height=50)
SETTINGS = Settings(llm_api_key=None, llm_model=None, llm_base_url=None)
CONFIG = llm.LLMConfig(vendor=Vendor.ANTHROPIC, model="claude-opus-5-5", api_key=SecretStr("k"))

Responder = Callable[[list[ModelMessage], AgentInfo], ModelResponse]


def factory(responder: Responder) -> llm.ModelFactory:
    return lambda _config: FunctionModel(responder)


def final(info: AgentInfo, output: dict[str, Any]) -> ModelResponse:
    return ModelResponse(parts=[ToolCallPart(info.output_tools[0].name, output)])


def prompt_of(message: ModelMessage) -> list[Any]:
    parts = [p for p in message.parts if isinstance(p, UserPromptPart)]
    content = parts[-1].content
    return [content] if isinstance(content, str) else list(content)


def tool_returns(message: ModelMessage) -> dict[str, str]:
    return {p.tool_name: str(p.content) for p in message.parts if isinstance(p, ToolReturnPart)}


def pair(a: str, b: str, *relations: Relation, kind: AdjacencyKind | None = None) -> llm.LLMPair:
    return llm.LLMPair(a=a, b=b, relations=list(relations), adjacency_kind=kind)


ENGINE = analysis.analyze_rectangles([R1, R2, R3], 10)
TRUTH = [
    pair("R1", "R2", Relation.CONTAINMENT, Relation.ADJACENCY, kind=AdjacencyKind.SUB_LINE),
    pair("R1", "R3", Relation.SEPARATE),
    pair("R3", "R2", Relation.SEPARATE),  # order within a pair does not matter
]


# --------------------------------------------------------------------------- compare


def test_compare_full_agreement() -> None:
    agreement = llm.compare(ENGINE, llm.VisionVerdict(pairs=TRUTH))
    assert (agreement.score, agreement.matched, agreement.total) == (1.0, 3, 3)


@pytest.mark.parametrize(
    "wrong",
    [
        pair("R1", "R2", Relation.CONTAINMENT),  # missed the adjacency
        pair("R1", "R2", Relation.CONTAINMENT, Relation.ADJACENCY, kind=AdjacencyKind.PARTIAL),
    ],
)
def test_compare_flags_wrong_pairs(wrong: llm.LLMPair) -> None:
    agreement = llm.compare(ENGINE, llm.VisionVerdict(pairs=[wrong, *TRUTH[1:]]))
    assert agreement.matched == 2
    assert agreement.score == pytest.approx(2 / 3)
    assert [p.match for p in agreement.pairs] == [False, True, True]


def test_compare_missing_pair() -> None:
    agreement = llm.compare(ENGINE, llm.VisionVerdict(pairs=TRUTH[:1]))
    missing = agreement.pairs[1]
    assert (missing.match, missing.llm_relations) == (False, None)


# --------------------------------------------------------------------------- actions


def test_apply_actions() -> None:
    actions: list[llm.CanvasAction] = [
        llm.DeleteAction(id="R3"),
        llm.UpdateAction(id="R2", x=60),
        llm.UpdateAction(id="nope", x=1),
        llm.AddAction(id="R4", x=100, y=0, width=10, height=10),
    ]
    result = llm.apply_actions([R1, R2, R3], actions)
    assert [r.id for r in result] == ["R1", "R2", "R4"]
    assert (result[1].x, result[1].y) == (60, 20)
    assert llm.apply_actions(result, [llm.ClearAction()]) == []


# --------------------------------------------------------------------------- config


def test_resolve_defaults_to_claude() -> None:
    config = llm.LLMConfig.resolve(SETTINGS, api_key="sk-secret-123")
    assert (config.vendor, config.model) == (Vendor.ANTHROPIC, "claude-opus-5-5")
    assert config.api_key is not None
    assert "sk-secret-123" not in repr(config)  # SecretStr keeps the key out of logs and reprs


@pytest.mark.parametrize(
    ("kwargs", "code"),
    [
        ({}, "llm_api_key_required"),
        ({"vendor": Vendor.OPENAI, "api_key": "k"}, "llm_model_required"),
        ({"vendor": Vendor.OPENAI_COMPATIBLE, "model": "llama"}, "llm_base_url_required"),
    ],
)
def test_resolve_errors(kwargs: dict[str, Any], code: str) -> None:
    with pytest.raises(llm.LLMError) as err:
        llm.LLMConfig.resolve(SETTINGS, **kwargs)
    assert (err.value.status, err.value.code) == (400, code)


def test_server_key_only_for_its_vendor() -> None:
    settings = Settings(llm_vendor=Vendor.GOOGLE, llm_model="gemini-x", llm_api_key="server")
    assert llm.server_llm_available(settings)
    config = llm.LLMConfig.resolve(settings)
    assert config.api_key is not None
    assert (config.model, config.api_key.get_secret_value()) == ("gemini-x", "server")
    with pytest.raises(llm.LLMError):
        llm.LLMConfig.resolve(settings, vendor=Vendor.ANTHROPIC)
    assert not llm.server_llm_available(SETTINGS)


def test_openai_compatible_needs_no_key() -> None:
    config = llm.LLMConfig.resolve(
        SETTINGS, vendor=Vendor.OPENAI_COMPATIBLE, model="llama", base_url="http://ollama:11434/v1"
    )
    assert config.api_key is None
    assert isinstance(llm.build_model(config), OpenAIChatModel)


@pytest.mark.parametrize(
    ("vendor", "cls"),
    [
        (Vendor.ANTHROPIC, AnthropicModel),
        (Vendor.OPENAI, OpenAIChatModel),
        (Vendor.GOOGLE, GoogleModel),
    ],
)
def test_build_model(vendor: Vendor, cls: type) -> None:
    model = llm.build_model(llm.LLMConfig(vendor=vendor, model="m", api_key=SecretStr("k")))
    assert isinstance(model, cls)
    assert model.model_name == "m"


def test_model_settings() -> None:
    opus = llm.model_settings(CONFIG)
    assert opus.get("anthropic_effort") == "high"
    assert opus.get("extra_body") == {"fallbacks": "default"}
    old = llm.model_settings(llm.LLMConfig(vendor=Vendor.ANTHROPIC, model="claude-haiku-4-5"))
    assert "anthropic_effort" not in old
    assert "extra_body" not in old
    assert llm.model_settings(llm.LLMConfig(vendor=Vendor.OPENAI, model="m")) == {
        "max_tokens": 16_000
    }


def test_model_suggestions() -> None:
    assert "claude-opus-5-5" in llm.model_suggestions(Vendor.ANTHROPIC)
    assert llm.model_suggestions(Vendor.OPENAI)
    assert not any("image" in m for m in llm.model_suggestions(Vendor.GOOGLE))
    assert llm.model_suggestions(Vendor.OPENAI_COMPATIBLE) == []


# --------------------------------------------------------------------------- vision


async def test_vision_check() -> None:
    seen: list[Any] = []

    def responder(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        assert isinstance(messages[0], ModelRequest)
        seen.extend(prompt_of(messages[0]))
        return final(info, llm.VisionVerdict(pairs=TRUTH[:2]).model_dump(mode="json"))

    result = await llm.vision_check(
        [R1, R2, R3],
        b"png",
        "image/png",
        config=CONFIG,
        settings=SETTINGS,
        factory=factory(responder),
    )
    assert "R1, R2, R3" in seen[0]
    assert any(isinstance(part, BinaryContent) and part.data == b"png" for part in seen)
    assert (result.agreement.matched, result.agreement.total) == (2, 3)
    assert result.usage.model == "claude-opus-5-5"
    assert result.usage.requests == 1


async def test_vision_rectangle_limits() -> None:
    with pytest.raises(ValueError, match="2 to 2"):
        await llm.vision_check(
            [R1, R2, R3],
            b"",
            "image/png",
            config=CONFIG,
            settings=Settings(max_vision_rectangles=2),
            factory=factory(final),  # type: ignore[arg-type]
        )


# --------------------------------------------------------------------------- chat


async def test_chat_checks_with_the_engine_then_acts() -> None:
    def responder(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        returns = tool_returns(messages[-1])
        if not returns:
            proposal = [R1.model_dump(), {"id": "R4", "x": 100, "y": 0, "width": 50, "height": 50}]
            return ModelResponse(
                parts=[
                    ToolCallPart("current_scene", {}),
                    ToolCallPart("check_scene", {"rectangles": proposal}),
                    ToolCallPart("generate_layout", {"count": 2, "scenario": "adjacency"}),
                ]
            )
        assert len(messages) == 5  # two history turns, the request, the tool calls, the returns
        assert "R1: x=0.0" in returns["current_scene"]
        assert "adjacency (proper)" not in returns["check_scene"]  # R4 is shorter than R1
        assert "adjacency" in returns["check_scene"]
        assert returns["generate_layout"].count("\n") == 1
        return final(
            info,
            {
                "message": "Added R4 next to R1.",
                "actions": [
                    {"op": "delete", "id": "R2"},
                    {"op": "add", "id": "R4", "x": 100, "y": 0, "width": 50, "height": 50},
                ],
            },
        )

    history = [
        llm.ChatTurn(role="user", content="hi"),
        llm.ChatTurn(role="assistant", content="hello"),
    ]
    result = await llm.chat(
        "put a square next to R1",
        [R1, R2],
        history,
        config=CONFIG,
        settings=SETTINGS,
        factory=factory(responder),
    )
    assert result.message == "Added R4 next to R1."
    assert [r.id for r in result.rectangles] == ["R1", "R4"]
    assert result.usage.requests == 2


async def test_chat_labels_unnamed_rectangles() -> None:
    def responder(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        return final(info, {"message": "ok", "actions": [{"op": "delete", "id": "R2"}]})

    unnamed = [R1.model_copy(update={"id": None}), R3.model_copy(update={"id": None})]
    result = await llm.chat(
        "remove the second",
        unnamed,
        [],
        config=CONFIG,
        settings=SETTINGS,
        factory=factory(responder),
    )
    assert [r.id for r in result.rectangles] == ["R1"]


def test_scene_tools_handle_small_and_invalid_scenes() -> None:
    class Ctx:
        def __init__(self, rects: list[RectangleIn]) -> None:
            self.deps = llm.ChatDeps(rectangles=rects, settings=Settings(max_scene_rectangles=2))

    assert llm.current_scene(Ctx([])) == "The canvas is empty."  # type: ignore[arg-type]
    assert llm.current_scene(Ctx([R1])).startswith("R1:")  # type: ignore[arg-type]
    assert llm.check_scene(Ctx([]), [R1, R2, R3]).startswith("Invalid scene")  # type: ignore[arg-type]


# --------------------------------------------------------------------------- errors


def http_error(category: type, status: int) -> ModelHTTPError:
    return ModelHTTPError.for_category(category, status_code=status, model_name="m", body=None)


@pytest.mark.parametrize(
    ("exc", "status", "code"),
    [
        (http_error(ModelAuthenticationError, 401), 400, "llm_auth_failed"),
        (http_error(ModelNotFoundError, 404), 400, "llm_model_not_found"),
        (http_error(ModelRateLimitError, 429), 429, "llm_rate_limited"),
        (http_error(ModelRequestRejectedError, 400), 400, "llm_request_rejected"),
        (http_error(ModelServerError, 500), 502, "llm_error"),
        (ModelConnectionError("m", "refused"), 502, "llm_unreachable"),
        (UnexpectedModelBehavior("nonsense"), 502, "llm_bad_output"),
    ],
)
async def test_vendor_errors_are_translated(exc: Exception, status: int, code: str) -> None:
    def responder(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        raise exc

    with pytest.raises(llm.LLMError) as err:
        await llm.chat("hi", [], [], config=CONFIG, settings=SETTINGS, factory=factory(responder))
    assert (err.value.status, err.value.code) == (status, code)


# --------------------------------------------------------------------------- monitoring


async def test_llm_calls_are_monitored() -> None:
    store = monitoring.configure(None)
    assert store is not None

    def responder(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
        if not tool_returns(messages[-1]):
            return ModelResponse(
                parts=[
                    ToolCallPart("check_scene", {"rectangles": [R1.model_dump(), R2.model_dump()]})
                ]
            )
        return final(info, {"message": "ok", "actions": []})

    with monitoring.client_scope("ui"):
        await llm.chat("hi", [], [], config=CONFIG, settings=SETTINGS, factory=factory(responder))
        await llm.vision_check(
            [R1, R2, R3],
            b"",
            "image/png",
            config=CONFIG,
            settings=SETTINGS,
            factory=factory(
                lambda m, info: final(info, {"pairs": [p.model_dump() for p in TRUTH]})
            ),
        )
        with pytest.raises(llm.LLMError):
            await llm.chat("hi", [], [], config=CONFIG, settings=SETTINGS, factory=factory(_fail))

    agents, _ = store.rows("agents", filters={"protocol": "llm"})
    assert [(a["operation"], a["ok"], a["error"]) for a in agents] == [
        ("chat", 0, "llm_unreachable"),
        ("vision", 1, None),
        ("chat", 1, None),
    ]
    assert agents[1]["agreement"] == 1.0
    assert {a["client"] for a in agents} == {"ui"}
    assert agents[2]["model"] == "claude-opus-5-5"
    assert agents[2]["input_tokens"] > 0
    clients = [a["client"] for a in store.rows("analyses")[0]]
    assert clients == [
        "ui",
        "llm",
    ]  # vision's engine check is the user's; the tool call is the model's


def _fail(messages: list[ModelMessage], info: AgentInfo) -> ModelResponse:
    raise ModelConnectionError("m", "refused")
