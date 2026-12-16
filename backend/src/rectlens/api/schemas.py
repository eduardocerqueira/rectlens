"""Request/response models. Responses mirror the core dataclasses one-to-one."""

from __future__ import annotations

from pydantic import BaseModel, ConfigDict, Field

from rectlens.core import AdjacencyKind, Rectangle, Relation, Side


class _FromCore(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class RectangleIn(BaseModel):
    """Axis-aligned rectangle; ``(x, y)`` is the top-left corner, y grows downwards."""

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


class HealthOut(BaseModel):
    status: str
    version: str
