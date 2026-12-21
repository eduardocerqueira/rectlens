"""Request/response models. Responses mirror the core dataclasses one-to-one."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict, Field

from rectlens.config import LogLevel
from rectlens.core import AdjacencyKind, Rectangle, Relation, Scenario, Side


class _FromCore(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class RectangleIn(BaseModel):
    """Axis-aligned rectangle; ``(x, y)`` is the bottom-left corner, y grows upwards."""

    model_config = ConfigDict(
        json_schema_extra={"examples": [{"id": "A", "x": 0, "y": 0, "width": 10, "height": 10}]}
    )

    id: str | None = Field(default=None, max_length=64)
    x: float = Field(allow_inf_nan=False)
    y: float = Field(allow_inf_nan=False)
    width: float = Field(gt=0, allow_inf_nan=False)
    height: float = Field(gt=0, allow_inf_nan=False)

    def to_core(self) -> Rectangle:
        return Rectangle(self.x, self.y, self.width, self.height, id=self.id)


class PairRequest(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "a": {"id": "A", "x": 0, "y": 0, "width": 10, "height": 10},
                    "b": {"id": "B", "x": 5, "y": 5, "width": 10, "height": 10},
                }
            ]
        }
    )

    a: RectangleIn
    b: RectangleIn


class RectangleOut(_FromCore):
    id: str | None
    x: float
    y: float
    width: float
    height: float


class PointOut(_FromCore):
    x: float
    y: float


class SegmentOut(_FromCore):
    start: PointOut
    end: PointOut


class IntersectionOut(_FromCore):
    intersects: bool
    points: list[PointOut]


class ContainmentOut(_FromCore):
    contains: bool
    container: str | None = Field(description='"a" or "b": which rectangle contains the other')


class SharedSideOut(_FromCore):
    side_a: Side
    side_b: Side
    segment: SegmentOut
    kind: AdjacencyKind


class AdjacencyOut(_FromCore):
    adjacent: bool
    kind: AdjacencyKind | None
    shared: list[SharedSideOut]


class PairAnalysisOut(_FromCore):
    a: RectangleOut
    b: RectangleOut
    relations: list[Relation]
    intersection: IntersectionOut
    containment: ContainmentOut
    adjacency: AdjacencyOut
    boundary_points: list[PointOut]


class SceneRequest(BaseModel):
    model_config = ConfigDict(
        json_schema_extra={
            "examples": [
                {
                    "rectangles": [
                        {"id": "R1", "x": 0, "y": 0, "width": 20, "height": 20},
                        {"id": "R2", "x": 0, "y": 5, "width": 5, "height": 5},
                        {"id": "R3", "x": 18, "y": 8, "width": 6, "height": 4},
                        {"id": "R4", "x": 15, "y": 20, "width": 10, "height": 5},
                        {"id": "R5", "x": 100, "y": 100, "width": 5, "height": 5},
                    ]
                }
            ]
        }
    )

    rectangles: list[RectangleIn]


class RectangleSummaryOut(_FromCore):
    id: str
    contains: list[str]
    contained_by: list[str]
    intersects: list[str]
    adjacent_to: list[str]
    identical_to: list[str]


class SceneAnalysisOut(_FromCore):
    rectangles: list[RectangleOut]
    pairs: list[PairAnalysisOut]
    summaries: list[RectangleSummaryOut]
    totals: dict[Relation, int]


class GenerateRequest(BaseModel):
    count: int = Field(default=5, ge=1, le=100)
    scenario: Scenario = Scenario.RANDOM
    width: int = Field(default=1200, ge=100, le=10_000, description="Canvas width")
    height: int = Field(default=800, ge=100, le=10_000, description="Canvas height")
    grid: int = Field(default=10, ge=1, le=100, description="Snap all coordinates to this grid")
    seed: int | None = Field(default=None, description="Set for reproducible output")


class GenerateOut(BaseModel):
    rectangles: list[RectangleOut]


class HealthOut(BaseModel):
    status: str
    version: str


class InfoOut(BaseModel):
    name: str
    version: str
    modes: list[str]
    server_llm: bool = Field(description="Advanced mode works without a browser-supplied key")
    log_level: str
    max_scene_rectangles: int
    links: dict[str, str]


class LogLevelBody(BaseModel):
    level: LogLevel


class ErrorOut(BaseModel):
    """Uniform error body for every non-2xx response."""

    code: str
    message: str
    details: Any | None = None
