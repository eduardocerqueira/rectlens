"""A2A agent: other agents send rectangles (data parts) or plain text and get the
classification back as a text summary plus the full analysis as a data part.

Endpoints: agent card at ``/.well-known/agent-card.json``, JSON-RPC at ``/a2a``.
"""

from __future__ import annotations

import re
import time
from typing import Any

from a2a.helpers import get_data_parts, get_message_text, new_data_part, new_message, new_text_part
from a2a.server.agent_execution import AgentExecutor, RequestContext
from a2a.server.events import EventQueue
from a2a.server.request_handlers import DefaultRequestHandler
from a2a.server.routes import (
    add_a2a_routes_to_fastapi,
    create_agent_card_routes,
    create_jsonrpc_routes,
)
from a2a.server.tasks import InMemoryTaskStore
from a2a.types import AgentCapabilities, AgentCard, AgentInterface, AgentProvider, AgentSkill
from a2a.utils.constants import PROTOCOL_VERSION_CURRENT
from a2a.utils.errors import UnsupportedOperationError
from fastapi import FastAPI
from pydantic import ValidationError

from rectlens import __version__
from rectlens.api.schemas import GenerateRequest, RectangleIn
from rectlens.config import Settings
from rectlens.core import Scenario
from rectlens.log import get_logger
from rectlens.services import analysis, llm, monitoring

A2A_PATH = "/a2a"
log = get_logger("agents.a2a")

HELP = """\
I classify axis-aligned rectangles (intersection, containment, adjacency).
Send either:
- a data part {"rectangles": [{"id": "A", "x": 0, "y": 0, "width": 10, "height": 10}, ...]}
  or {"a": {...}, "b": {...}};
- text with rectangles as x,y,width,height, e.g. "A=0,0,14,10 B=12,4,7,2";
- text like "generate 6 mixed" (random, containment, intersection, adjacency, mixed).
Other text goes to the LLM assistant when the server has one configured."""

_NUM = r"-?\d+(?:\.\d+)?"
_RECT = re.compile(
    rf"(?:([A-Za-z]\w*)\s*[=:]\s*)?\(?\s*({_NUM})\s*,\s*({_NUM})\s*,\s*({_NUM})\s*,\s*({_NUM})\s*\)?"
)
_GENERATE = re.compile(r"\bgenerate\s+(\d+)(?:\s+(\w+))?", re.IGNORECASE)


def _rects_from_text(text: str) -> list[RectangleIn]:
    return [
        RectangleIn(id=rid or None, x=float(x), y=float(y), width=float(w), height=float(h))
        for rid, x, y, w, h in _RECT.findall(text)
    ]


def _int_floats(value: Any) -> Any:
    """Protobuf ``Value`` turns ints into floats; restore whole numbers."""
    if isinstance(value, float) and value.is_integer():
        return int(value)
    if isinstance(value, dict):
        return {k: _int_floats(v) for k, v in value.items()}
    if isinstance(value, list):
        return [_int_floats(v) for v in value]
    return value


Reply = tuple[str, dict[str, Any] | None]
"""Summary text and, when there is one, the structured result."""


def respond(data_parts: list[Any], text: str, settings: Settings) -> Reply | None:
    """Deterministic (basic-mode) skill dispatch; ``None`` when the request is free text."""
    for raw in data_parts:
        data = _int_floats(raw)
        if isinstance(data, dict) and "rectangles" in data:
            rects = [RectangleIn.model_validate(r) for r in data["rectangles"]]
            break
        if isinstance(data, dict) and {"a", "b"} <= data.keys():
            pair = analysis.analyze_pair(
                RectangleIn.model_validate(data["a"]), RectangleIn.model_validate(data["b"])
            )
            return analysis.describe_pair(pair), pair.model_dump(mode="json")
    else:
        if match := _GENERATE.search(text):
            scenario = Scenario(match.group(2).lower()) if match.group(2) else Scenario.MIXED
            generated = analysis.generate_rectangles(
                GenerateRequest(count=int(match.group(1)), scenario=scenario)
            )
            rects = [RectangleIn.model_validate(r.model_dump()) for r in generated.rectangles]
        else:
            rects = _rects_from_text(text)
        if len(rects) < 2:
            return None

    scene = analysis.analyze_rectangles(rects, settings.max_scene_rectangles)
    return analysis.describe_scene(scene), scene.model_dump(mode="json")


async def ask_llm(text: str, settings: Settings) -> Reply:
    """Free text: the server-side LLM answers (advanced mode), else the help text."""
    if not text.strip() or not llm.server_llm_available(settings):
        return HELP, None
    try:
        result = await llm.chat(
            text,
            [],
            [],
            config=llm.LLMConfig.resolve(settings),
            settings=settings,
            factory=llm.build_model,  # looked up per call so tests can swap it
        )
    except llm.LLMError as exc:
        log.error("a2a llm request failed: %s", exc.code)
        return f"The assistant is unavailable ({exc.code}).\n\n{HELP}", None
    return result.message, result.model_dump(mode="json", include={"actions", "rectangles"})


class RectLensExecutor(AgentExecutor):
    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    async def execute(self, context: RequestContext, event_queue: EventQueue) -> None:
        message = context.message
        data_parts = get_data_parts(message.parts) if message else []
        text = get_message_text(message) if message else ""
        start = time.perf_counter()
        operation = "analyze"
        with monitoring.client_scope("a2a"):
            try:
                reply = respond(data_parts, text, self.settings)
            except (ValueError, ValidationError) as exc:
                operation, reply = "invalid", (f"Invalid request: {exc}\n\n{HELP}", None)
            if reply is None:
                operation = "chat"
                reply = await ask_llm(text, self.settings)
        summary, data = reply
        monitoring.record(
            "agents",
            client="a2a",
            protocol="a2a",
            operation=operation if data is not None or operation != "chat" else "help",
            duration_ms=(time.perf_counter() - start) * 1000,
            ok=operation != "invalid",
        )
        log.info("a2a request handled: %s", summary.splitlines()[0])
        parts = [new_text_part(summary)]
        if data is not None:
            parts.append(new_data_part(data))
        await event_queue.enqueue_event(new_message(parts, context_id=context.context_id))

    async def cancel(self, context: RequestContext, event_queue: EventQueue) -> None:
        raise UnsupportedOperationError()


def agent_card(settings: Settings) -> AgentCard:
    base = settings.public_url.rstrip("/")
    return AgentCard(
        name="rectlens",
        description="Classifies axis-aligned rectangles: intersection (with points), "
        "containment and adjacency (proper, sub-line, partial). Multi-label, every pair.",
        version=__version__,
        provider=AgentProvider(
            organization="rectlens", url="https://github.com/eduardocerqueira/rectlens"
        ),
        documentation_url="https://github.com/eduardocerqueira/rectlens/blob/main/docs/agents.md",
        supported_interfaces=[
            AgentInterface(
                url=f"{base}{A2A_PATH}",
                protocol_binding="JSONRPC",
                protocol_version=PROTOCOL_VERSION_CURRENT,
            )
        ],
        capabilities=AgentCapabilities(streaming=False, push_notifications=False),
        default_input_modes=["application/json", "text/plain"],
        default_output_modes=["text/plain", "application/json"],
        skills=[
            AgentSkill(
                id="analyze_scene",
                name="Analyze rectangles",
                description="Classify every pair among the given rectangles.",
                tags=["geometry", "rectangles", "intersection", "containment", "adjacency"],
                examples=[
                    '{"rectangles": [{"x":0,"y":0,"width":14,"height":10},'
                    '{"x":12,"y":4,"width":7,"height":2}]}',
                    "A=0,0,20,20 B=0,5,5,5 C=18,8,6,4",
                ],
            ),
            AgentSkill(
                id="generate_scene",
                name="Generate and analyze",
                description="Generate example rectangles for a scenario and classify them.",
                tags=["geometry", "generator"],
                examples=["generate 6 mixed", "generate 4 adjacency"],
            ),
        ],
    )


def mount_a2a(app: FastAPI, settings: Settings) -> None:
    card = agent_card(settings)
    handler = DefaultRequestHandler(
        agent_executor=RectLensExecutor(settings),
        task_store=InMemoryTaskStore(),
        agent_card=card,
    )
    add_a2a_routes_to_fastapi(
        app,
        agent_card_routes=create_agent_card_routes(card),
        jsonrpc_routes=create_jsonrpc_routes(handler, rpc_url=A2A_PATH),
    )
