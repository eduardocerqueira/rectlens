"""MCP server (streamable HTTP at ``/mcp``) exposing rectlens as tools for LLM agents."""

import time
from collections.abc import Callable
from typing import Annotated, Any

from mcp.server.mcpserver import Context, MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp_types import ToolAnnotations
from pydantic import Field, ValidationError

from rectlens import __version__
from rectlens.api.schemas import (
    GenerateOut,
    GenerateRequest,
    PairAnalysisOut,
    RectangleIn,
    SceneAnalysisOut,
)
from rectlens.config import Settings
from rectlens.core import Scenario
from rectlens.core.definitions import DEFINITIONS
from rectlens.services import analysis, monitoring

INSTRUCTIONS = """\
rectlens classifies axis-aligned rectangles. A rectangle is {id?, x, y, width, height};
(x, y) is the bottom-left corner and y grows upwards. Relations are multi-label:
intersection (interiors overlap, neither contains the other; with crossing points),
containment (one wholly inside the other, touching allowed), adjacency (a shared side
segment: proper, sub-line or partial), identical, or separate.
Use analyze_scene for several rectangles (it classifies every pair) and describe_scene
when you need a short plain-English summary to show a user."""

_READ_ONLY = ToolAnnotations(read_only_hint=True, idempotent_hint=True, open_world_hint=False)


def _tool[T](fn: Callable[[], T]) -> T:
    """Surface domain errors (limits, duplicate ids) to the agent instead of hiding them."""
    try:
        return fn()
    except ValueError as exc:
        raise ToolError(str(exc)) from exc


def _error(exc: Exception) -> str:
    """What the monitoring row keeps: field names for rejected arguments, never their values."""
    if isinstance(exc.__cause__, ValidationError):
        fields = sorted({".".join(map(str, e["loc"])) for e in exc.__cause__.errors()})
        return f"invalid arguments: {', '.join(fields)}"
    return str(exc) if isinstance(exc, ToolError) else type(exc).__name__


class RecordedMCPServer(MCPServer[Any]):
    """Records every tool call (unknown tools and rejected arguments included) as the
    ``mcp`` client."""

    async def call_tool(
        self, name: str, arguments: dict[str, Any], context: Context[Any, Any] | None = None
    ) -> Any:
        error = None
        start = time.perf_counter()
        with monitoring.client_scope("mcp"):
            try:
                return await super().call_tool(name, arguments, context)
            except Exception as exc:
                error = _error(exc)
                raise
            finally:
                monitoring.record(
                    "agents",
                    protocol="mcp",
                    operation=name[:64],
                    duration_ms=(time.perf_counter() - start) * 1000,
                    ok=error is None,
                    error=error,
                )


Rectangles = Annotated[list[RectangleIn], Field(min_length=1, description="Rectangles to classify")]


def build_mcp_server(settings: Settings) -> RecordedMCPServer:
    server = RecordedMCPServer(
        name="rectlens",
        title="rectlens",
        description="Intersection, containment and adjacency analysis for rectangles.",
        instructions=INSTRUCTIONS,
        version=__version__,
        log_level=settings.log_level,
    )

    @server.tool(annotations=_READ_ONLY)
    def analyze_pair(a: RectangleIn, b: RectangleIn) -> PairAnalysisOut:
        """Classify two rectangles: every relation between them, intersection points,
        which one is the container, and the shared side segments."""
        return _tool(lambda: analysis.analyze_pair(a, b))

    @server.tool(annotations=_READ_ONLY)
    def analyze_scene(rectangles: Rectangles) -> SceneAnalysisOut:
        """Classify every pair among the rectangles, with a per-rectangle summary
        (contains, contained_by, intersects, adjacent_to) and totals per relation."""
        return _tool(
            lambda: analysis.analyze_rectangles(rectangles, settings.max_scene_rectangles),
        )

    @server.tool(annotations=_READ_ONLY)
    def describe_scene(rectangles: Rectangles) -> str:
        """Plain-English summary of every related pair, ready to show a user."""
        return _tool(
            lambda: analysis.describe_scene(
                analysis.analyze_rectangles(rectangles, settings.max_scene_rectangles)
            ),
        )

    @server.tool(annotations=ToolAnnotations(read_only_hint=True, open_world_hint=False))
    def generate_rectangles(
        count: Annotated[int, Field(ge=1, le=100)] = 5,
        scenario: Scenario = Scenario.MIXED,
        seed: int | None = None,
    ) -> GenerateOut:
        """Generate grid-aligned example rectangles: random, or chains showing
        containment, intersection or adjacency, or a mix (pass seed to reproduce)."""
        return _tool(
            lambda: analysis.generate_rectangles(
                GenerateRequest(count=count, scenario=scenario, seed=seed)
            ),
        )

    @server.resource("rectlens://definitions", mime_type="text/markdown")
    def definitions() -> str:
        """Formal definitions of every relation rectlens reports."""
        return DEFINITIONS

    return server
