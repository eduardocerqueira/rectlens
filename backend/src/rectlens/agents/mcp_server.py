"""MCP server (streamable HTTP at ``/mcp``) exposing rectlens as tools for LLM agents."""

from collections.abc import Callable
from typing import Annotated

from mcp.server.mcpserver import MCPServer
from mcp.server.mcpserver.exceptions import ToolError
from mcp_types import ToolAnnotations
from pydantic import Field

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
from rectlens.services import analysis

INSTRUCTIONS = """\
rectlens classifies axis-aligned rectangles. A rectangle is {id?, x, y, width, height};
(x, y) is the top-left corner and y grows downwards. Relations are multi-label:
intersection (interiors overlap, neither contains the other; with crossing points),
containment (one wholly inside the other, touching allowed), adjacency (a shared side
segment: proper, sub-line or partial), identical, or separate.
Use analyze_scene for several rectangles (it classifies every pair) and describe_scene
when you need a short plain-English summary to show a user."""

DEFINITIONS = """\
# rectlens relation definitions

- intersection: the interiors overlap and neither rectangle contains the other.
  `points` lists every point where perpendicular sides meet.
- containment: B lies wholly inside A, boundary included, and B != A.
- adjacency: a side of A and a side of B are collinear and share a segment of positive
  length. proper = equal sides; sub-line = one side lies wholly on the other; partial =
  the sides only overlap in part.
- identical: same geometry (also proper adjacency on all four sides).
- separate: none of the above. Corner-only touching is separate.

Relations combine, e.g. containment + adjacency (sub-line) for an inner rectangle that
touches its container's side.
"""

_READ_ONLY = ToolAnnotations(read_only_hint=True, idempotent_hint=True, open_world_hint=False)


def _domain[T](fn: Callable[[], T]) -> T:
    """Surface domain errors (limits, duplicate ids) to the agent instead of hiding them."""
    try:
        return fn()
    except ValueError as exc:
        raise ToolError(str(exc)) from exc


Rectangles = Annotated[list[RectangleIn], Field(min_length=1, description="Rectangles to classify")]


def build_mcp_server(settings: Settings) -> MCPServer:
    server = MCPServer(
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
        return _domain(lambda: analysis.analyze_pair(a, b))

    @server.tool(annotations=_READ_ONLY)
    def analyze_scene(rectangles: Rectangles) -> SceneAnalysisOut:
        """Classify every pair among the rectangles, with a per-rectangle summary
        (contains, contained_by, intersects, adjacent_to) and totals per relation."""
        return _domain(
            lambda: analysis.analyze_rectangles(rectangles, settings.max_scene_rectangles)
        )

    @server.tool(annotations=_READ_ONLY)
    def describe_scene(rectangles: Rectangles) -> str:
        """Plain-English summary of every related pair, ready to show a user."""
        scene = _domain(
            lambda: analysis.analyze_rectangles(rectangles, settings.max_scene_rectangles)
        )
        return analysis.describe_scene(scene)

    @server.tool(annotations=ToolAnnotations(read_only_hint=True, open_world_hint=False))
    def generate_rectangles(
        count: Annotated[int, Field(ge=1, le=100)] = 5,
        scenario: Scenario = Scenario.MIXED,
        seed: int | None = None,
    ) -> GenerateOut:
        """Generate grid-aligned example rectangles: random, or chains showing
        containment, intersection or adjacency, or a mix (pass seed to reproduce)."""
        return analysis.generate_rectangles(
            GenerateRequest(count=count, scenario=scenario, seed=seed)
        )

    @server.resource("rectlens://definitions", mime_type="text/markdown")
    def definitions() -> str:
        """Formal definitions of every relation rectlens reports."""
        return DEFINITIONS

    return server
