"""Advanced mode: pydantic-ai agents over the geometry engine.

* **Vision**: the model classifies every pair from a picture of the canvas; the engine verifies
  it and the two verdicts are compared.
* **Chat**: natural-language requests become canvas actions; the agent checks its proposals
  with the engine (tools) before answering.

API keys arrive per request (or from server settings), are held as ``SecretStr`` and are never
logged, stored or returned.
"""

from __future__ import annotations

import os
import re
import time
from collections.abc import Awaitable, Callable
from dataclasses import dataclass
from typing import Annotated, Literal

import pydantic_ai
from pydantic import BaseModel, Field, SecretStr
from pydantic_ai import Agent, BinaryContent, ModelSettings, RunContext
from pydantic_ai.exceptions import (
    AgentRunError,
    ModelAPIError,
    ModelAuthenticationError,
    ModelConnectionError,
    ModelNotFoundError,
    ModelQuotaExceededError,
    ModelRateLimitError,
    ModelRequestRejectedError,
)
from pydantic_ai.messages import ModelMessage, ModelRequest, ModelResponse, TextPart, UserPromptPart
from pydantic_ai.models import Model, known_model_names
from pydantic_ai.models.anthropic import AnthropicModel, AnthropicModelSettings
from pydantic_ai.models.google import GoogleModel
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.anthropic import AnthropicProvider
from pydantic_ai.providers.google import GoogleProvider
from pydantic_ai.providers.openai import OpenAIProvider
from pydantic_ai.usage import RunUsage, UsageLimits

from rectlens.api.schemas import GenerateRequest, RectangleIn, SceneAnalysisOut
from rectlens.config import Settings, Vendor
from rectlens.core import AdjacencyKind, Relation, Scenario
from rectlens.core.definitions import DEFINITIONS
from rectlens.log import get_logger
from rectlens.services import analysis, monitoring

# A server owns its output and must not phone home for version checks.
pydantic_ai.BANNER_ENABLED = False
os.environ.setdefault("PYDANTIC_AI_NO_VERSION_CHECK", "1")

log = get_logger("services.llm")

DEFAULT_MODELS: dict[Vendor, str | None] = {
    Vendor.ANTHROPIC: "claude-opus-5-5",
    Vendor.OPENAI: None,
    Vendor.GOOGLE: None,
    Vendor.OPENAI_COMPATIBLE: None,
}
"""Default model per vendor; ``None`` means the user picks one (suggestions come from
pydantic-ai's curated list of current models)."""

_SUGGESTION_PREFIX = {
    Vendor.ANTHROPIC: "anthropic:",
    Vendor.OPENAI: "openai:",
    Vendor.GOOGLE: "google:",
}
_NOT_CHAT = re.compile(r"image|banana|tts|audio|embed", re.IGNORECASE)
_EFFORT_MODELS = re.compile(r"^claude-(opus|sonnet|haiku|fable|mythos)-([5-9]|4-[6-9])")
_FALLBACK_MODELS = {"claude-opus-5-5", "claude-opus-5", "claude-fable-5-2", "claude-fable-5-1"}
_MAX_TOKENS = 16_000
_LIMITS = UsageLimits(request_limit=8)
MAX_HISTORY = 20


def model_suggestions(vendor: Vendor) -> list[str]:
    prefix = _SUGGESTION_PREFIX.get(vendor)
    if prefix is None:
        return []
    names = [n.removeprefix(prefix) for n in known_model_names() if n.startswith(prefix)]
    return [n for n in names if not _NOT_CHAT.search(n)]


# --------------------------------------------------------------------------- errors


class LLMError(Exception):
    """A vendor or configuration failure, mapped to an HTTP status and error code."""

    def __init__(self, status: int, code: str, message: str) -> None:
        super().__init__(message)
        self.status = status
        self.code = code


_ERRORS: list[tuple[type[AgentRunError] | tuple[type[AgentRunError], ...], int, str, str]] = [
    (ModelAuthenticationError, 400, "llm_auth_failed", "the vendor rejected the API key"),
    (ModelNotFoundError, 400, "llm_model_not_found", "the vendor does not know this model"),
    (
        (ModelRateLimitError, ModelQuotaExceededError),
        429,
        "llm_rate_limited",
        "the vendor rate limit or quota was hit",
    ),
    (ModelRequestRejectedError, 400, "llm_request_rejected", "the vendor rejected the request"),
    (ModelConnectionError, 502, "llm_unreachable", "could not reach the vendor endpoint"),
    (ModelAPIError, 502, "llm_error", "the vendor returned an error"),
]
"""First match wins, so subclasses come before their bases."""


def _translate(exc: AgentRunError) -> LLMError:
    for types, status, code, message in _ERRORS:
        if isinstance(exc, types):
            return LLMError(status, code, f"{message}: {exc}")
    return LLMError(502, "llm_bad_output", f"the model did not produce a usable answer: {exc}")


# --------------------------------------------------------------------------- models


@dataclass(frozen=True)
class LLMConfig:
    vendor: Vendor
    model: str
    api_key: SecretStr | None = None
    base_url: str | None = None

    @classmethod
    def resolve(
        cls,
        settings: Settings,
        *,
        vendor: Vendor | None = None,
        model: str | None = None,
        api_key: str | None = None,
        base_url: str | None = None,
    ) -> LLMConfig:
        """Request values win; a missing key falls back to the server key for the same vendor."""
        vendor = vendor or settings.llm_vendor
        same_vendor = vendor == settings.llm_vendor
        key = SecretStr(api_key) if api_key else (settings.llm_api_key if same_vendor else None)
        model = model or (settings.llm_model if same_vendor else None) or DEFAULT_MODELS[vendor]
        base_url = base_url or (settings.llm_base_url if same_vendor else None)
        if not model:
            raise LLMError(400, "llm_model_required", f"choose a model for {vendor.value}")
        if vendor is Vendor.OPENAI_COMPATIBLE and not base_url:
            raise LLMError(400, "llm_base_url_required", "openai-compatible needs a base URL")
        if vendor is not Vendor.OPENAI_COMPATIBLE and key is None:
            raise LLMError(400, "llm_api_key_required", f"an API key for {vendor.value} is needed")
        return cls(vendor=vendor, model=model, api_key=key, base_url=base_url)


def server_llm_available(settings: Settings) -> bool:
    try:
        LLMConfig.resolve(settings)
    except LLMError:
        return False
    return True


def build_model(config: LLMConfig) -> Model:
    key = config.api_key.get_secret_value() if config.api_key else None
    match config.vendor:
        case Vendor.ANTHROPIC:
            return AnthropicModel(
                config.model, provider=AnthropicProvider(api_key=key, base_url=config.base_url)
            )
        case Vendor.OPENAI:
            return OpenAIChatModel(
                config.model, provider=OpenAIProvider(api_key=key, base_url=config.base_url)
            )
        case Vendor.GOOGLE:
            return GoogleModel(config.model, provider=GoogleProvider(api_key=key))
        case Vendor.OPENAI_COMPATIBLE:
            # Local servers (Ollama...) ignore the key, but the client needs a non-empty one.
            return OpenAIChatModel(
                config.model,
                provider=OpenAIProvider(api_key=key or "not-needed", base_url=config.base_url),
            )


ModelFactory = Callable[[LLMConfig], Model]


def model_settings(config: LLMConfig) -> ModelSettings:
    if config.vendor is not Vendor.ANTHROPIC:
        return ModelSettings(max_tokens=_MAX_TOKENS)
    settings = AnthropicModelSettings(max_tokens=_MAX_TOKENS)
    if _EFFORT_MODELS.match(config.model):
        settings["anthropic_effort"] = "high"
    if config.model in _FALLBACK_MODELS:
        # Server-side refusal fallback: a declined request is retried on a suitable model.
        settings["anthropic_betas"] = ["server-side-fallback-2026-07-01"]
        settings["extra_body"] = {"fallbacks": "default"}
    return settings


class UsageOut(BaseModel):
    vendor: Vendor
    model: str
    requests: int
    input_tokens: int
    output_tokens: int

    @classmethod
    def of(cls, config: LLMConfig, usage: RunUsage) -> UsageOut:
        return cls(
            vendor=config.vendor,
            model=config.model,
            requests=usage.requests,
            input_tokens=usage.input_tokens,
            output_tokens=usage.output_tokens,
        )


async def _run[T](
    operation: str, config: LLMConfig, run: Callable[[], Awaitable[T]]
) -> tuple[T, float]:
    """Run an agent as the ``llm`` client (so its engine calls are attributed to it),
    translate vendor errors, and record failures; returns the result and its duration."""
    caller = monitoring.current_client.get()
    start = time.perf_counter()
    try:
        with monitoring.client_scope("llm"):
            return await run(), (time.perf_counter() - start) * 1000
    except AgentRunError as exc:
        error = _translate(exc)
        monitoring.record(
            "agents",
            client=caller,
            protocol="llm",
            operation=operation,
            vendor=config.vendor.value,
            model=config.model,
            duration_ms=(time.perf_counter() - start) * 1000,
            ok=False,
            error=error.code,
        )
        raise error from exc


def _record_success(
    operation: str, config: LLMConfig, usage: RunUsage, ms: float, agreement: float | None = None
) -> None:
    monitoring.record(
        "agents",
        protocol="llm",
        operation=operation,
        vendor=config.vendor.value,
        model=config.model,
        input_tokens=usage.input_tokens,
        output_tokens=usage.output_tokens,
        duration_ms=ms,
        ok=True,
        agreement=agreement,
    )


# --------------------------------------------------------------------------- vision

VISION_INSTRUCTIONS = f"""\
You classify axis-aligned rectangles drawn on a canvas, using only the image.
Each rectangle shows its label (R1, R2, ...). Classify every unordered pair of the labels
you are given, exactly once, with all the relations that apply.

{DEFINITIONS}
Give `adjacency_kind` only when the relations include adjacency. Keep `reason` short."""


class LLMPair(BaseModel):
    a: str = Field(description="Label of the first rectangle")
    b: str = Field(description="Label of the second rectangle")
    relations: list[Relation] = Field(min_length=1)
    adjacency_kind: AdjacencyKind | None = None
    reason: str = Field(default="", max_length=400)


class VisionVerdict(BaseModel):
    pairs: list[LLMPair]
    notes: str = Field(default="", max_length=1000, description="Anything uncertain in the image")


class PairComparison(BaseModel):
    a: str
    b: str
    engine_relations: list[Relation]
    engine_adjacency_kind: AdjacencyKind | None
    llm_relations: list[Relation] | None
    llm_adjacency_kind: AdjacencyKind | None
    llm_reason: str | None
    match: bool


class Agreement(BaseModel):
    score: float = Field(description="Share of pairs where the model matches the engine, 0..1")
    matched: int
    total: int
    pairs: list[PairComparison]


def compare(engine: SceneAnalysisOut, verdict: VisionVerdict) -> Agreement:
    """Pair-by-pair comparison; a pair matches when relations (and adjacency kind) agree."""
    by_pair = {frozenset((p.a, p.b)): p for p in verdict.pairs}
    rows = []
    for pair in engine.pairs:
        a, b = pair.a.id or "", pair.b.id or ""
        llm = by_pair.get(frozenset((a, b)))
        kind = pair.adjacency.kind
        match = (
            llm is not None
            and set(llm.relations) == set(pair.relations)
            and (Relation.ADJACENCY not in pair.relations or llm.adjacency_kind == kind)
        )
        rows.append(
            PairComparison(
                a=a,
                b=b,
                engine_relations=pair.relations,
                engine_adjacency_kind=kind,
                llm_relations=llm.relations if llm else None,
                llm_adjacency_kind=llm.adjacency_kind if llm else None,
                llm_reason=llm.reason if llm else None,
                match=match,
            )
        )
    matched = sum(r.match for r in rows)
    return Agreement(
        score=matched / len(rows) if rows else 1.0, matched=matched, total=len(rows), pairs=rows
    )


class VisionResult(BaseModel):
    engine: SceneAnalysisOut
    llm: VisionVerdict
    agreement: Agreement
    usage: UsageOut


vision_agent = Agent(output_type=VisionVerdict, instructions=VISION_INSTRUCTIONS)


async def vision_check(
    rectangles: list[RectangleIn],
    image: bytes,
    media_type: str,
    *,
    config: LLMConfig,
    settings: Settings,
    factory: ModelFactory = build_model,
) -> VisionResult:
    if not 2 <= len(rectangles) <= settings.max_vision_rectangles:
        raise ValueError(f"vision check needs 2 to {settings.max_vision_rectangles} rectangles")
    engine = analysis.analyze_rectangles(rectangles, settings.max_scene_rectangles)
    labels = ", ".join(r.id or "" for r in engine.rectangles)
    prompt = f"Rectangles on the canvas: {labels}. Classify all {len(engine.pairs)} pairs."
    run, ms = await _run(
        "vision",
        config,
        lambda: vision_agent.run(
            [prompt, BinaryContent(data=image, media_type=media_type)],
            model=factory(config),
            model_settings=model_settings(config),
            usage_limits=_LIMITS,
        ),
    )
    agreement = compare(engine, run.output)
    _record_success("vision", config, run.usage, ms, agreement.score)
    log.info("vision check with %s:%s", config.vendor, config.model)
    return VisionResult(
        engine=engine, llm=run.output, agreement=agreement, usage=UsageOut.of(config, run.usage)
    )


# --------------------------------------------------------------------------- chat

CHAT_INSTRUCTIONS = f"""\
You are the rectlens assistant. You explain and edit a canvas of axis-aligned rectangles.
Coordinates: (x, y) is the bottom-left corner, y grows upwards, the visible canvas is about
1200 x 800 and positions snap to a 10-unit grid. Rectangles are labelled R1, R2, ...

{DEFINITIONS}
To change the canvas, return actions: add (new label + geometry), update (existing label,
any of x, y, width, height), delete (label) or clear. Before proposing a layout, verify it
with `check_scene`; never guess a classification, use the tools. Reply briefly and say
what you changed. If the request is unrelated to rectangles, say what you can help with."""


class AddAction(BaseModel):
    op: Literal["add"] = "add"
    id: str = Field(max_length=64)
    x: float
    y: float
    width: float = Field(gt=0)
    height: float = Field(gt=0)


class UpdateAction(BaseModel):
    op: Literal["update"] = "update"
    id: str = Field(max_length=64)
    x: float | None = None
    y: float | None = None
    width: float | None = Field(default=None, gt=0)
    height: float | None = Field(default=None, gt=0)


class DeleteAction(BaseModel):
    op: Literal["delete"] = "delete"
    id: str = Field(max_length=64)


class ClearAction(BaseModel):
    op: Literal["clear"] = "clear"


CanvasAction = Annotated[
    AddAction | UpdateAction | DeleteAction | ClearAction, Field(discriminator="op")
]


class ChatReply(BaseModel):
    message: str = Field(description="Short answer for the user")
    actions: list[CanvasAction] = Field(default_factory=list)


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(max_length=4000)


class ChatResult(BaseModel):
    message: str
    actions: list[CanvasAction]
    rectangles: list[RectangleIn] = Field(description="The canvas after applying the actions")
    usage: UsageOut


@dataclass
class ChatDeps:
    rectangles: list[RectangleIn]
    settings: Settings


chat_agent = Agent(output_type=ChatReply, deps_type=ChatDeps, instructions=CHAT_INSTRUCTIONS)


@chat_agent.tool
def current_scene(ctx: RunContext[ChatDeps]) -> str:
    """The rectangles currently on the canvas and how every pair is classified."""
    rects = ctx.deps.rectangles
    if not rects:
        return "The canvas is empty."
    listing = "\n".join(f"{r.id}: x={r.x} y={r.y} width={r.width} height={r.height}" for r in rects)
    if len(rects) < 2:
        return listing
    scene = analysis.analyze_rectangles(rects, ctx.deps.settings.max_scene_rectangles)
    return f"{listing}\n\n{analysis.describe_scene(scene, include_separate=True)}"


@chat_agent.tool
def check_scene(ctx: RunContext[ChatDeps], rectangles: list[RectangleIn]) -> str:
    """Classify a proposed set of rectangles (e.g. the canvas after your actions)."""
    try:
        scene = analysis.analyze_rectangles(rectangles, ctx.deps.settings.max_scene_rectangles)
    except ValueError as exc:
        return f"Invalid scene: {exc}"
    return analysis.describe_scene(scene, include_separate=True)


@chat_agent.tool_plain
def generate_layout(count: int, scenario: Scenario) -> str:
    """Generate an example layout for a scenario; use it as a starting point."""
    out = analysis.generate_rectangles(
        GenerateRequest(count=max(1, min(count, 20)), scenario=scenario)
    )
    return "\n".join(
        f"{r.id}: x={r.x} y={r.y} width={r.width} height={r.height}" for r in out.rectangles
    )


def apply_actions(rectangles: list[RectangleIn], actions: list[CanvasAction]) -> list[RectangleIn]:
    """The canvas after the actions; updates or deletes of unknown labels are ignored."""
    scene = {r.id: r for r in rectangles}
    for action in actions:
        match action:
            case ClearAction():
                scene.clear()
            case AddAction():
                scene[action.id] = RectangleIn.model_validate(action.model_dump(exclude={"op"}))
            case UpdateAction() if action.id in scene:
                changes = action.model_dump(exclude={"op", "id"}, exclude_none=True)
                scene[action.id] = scene[action.id].model_copy(update=changes)
            case DeleteAction():
                scene.pop(action.id, None)
    return list(scene.values())


def _history(turns: list[ChatTurn]) -> list[ModelMessage]:
    return [
        ModelRequest(parts=[UserPromptPart(t.content)])
        if t.role == "user"
        else ModelResponse(parts=[TextPart(t.content)])
        for t in turns[-MAX_HISTORY:]
    ]


async def chat(
    message: str,
    rectangles: list[RectangleIn],
    history: list[ChatTurn],
    *,
    config: LLMConfig,
    settings: Settings,
    factory: ModelFactory = build_model,
) -> ChatResult:
    labelled = [
        r if r.id else r.model_copy(update={"id": f"R{i}"}) for i, r in enumerate(rectangles, 1)
    ]
    run, ms = await _run(
        "chat",
        config,
        lambda: chat_agent.run(
            message,
            message_history=_history(history),
            deps=ChatDeps(rectangles=labelled, settings=settings),
            model=factory(config),
            model_settings=model_settings(config),
            usage_limits=_LIMITS,
        ),
    )
    _record_success("chat", config, run.usage, ms)
    log.info("chat with %s:%s, %d actions", config.vendor, config.model, len(run.output.actions))
    return ChatResult(
        message=run.output.message,
        actions=run.output.actions,
        rectangles=apply_actions(labelled, run.output.actions),
        usage=UsageOut.of(config, run.usage),
    )
