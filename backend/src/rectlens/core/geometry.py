"""Geometric primitives: points, axis-aligned segments and rectangles.

Coordinates follow the mathematical convention: ``y`` grows upwards, so a
rectangle's *bottom* side is at its minimum ``y`` and its *top* side at its maximum.
The algorithms only compare min/max values, so results would be identical in a
y-down (screen) system; only the side names would flip.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from enum import StrEnum

EPS = 1e-9
"""Absolute tolerance used for every floating-point comparison."""


def eq(a: float, b: float) -> bool:
    """``a == b`` within :data:`EPS`."""
    return abs(a - b) <= EPS


def lt(a: float, b: float) -> bool:
    """``a < b`` by more than :data:`EPS`."""
    return a < b - EPS


def le(a: float, b: float) -> bool:
    """``a <= b`` within :data:`EPS`."""
    return a <= b + EPS


class Orientation(StrEnum):
    HORIZONTAL = "horizontal"
    VERTICAL = "vertical"


class Side(StrEnum):
    LEFT = "left"
    RIGHT = "right"
    TOP = "top"
    BOTTOM = "bottom"


@dataclass(frozen=True, slots=True)
class Point:
    x: float
    y: float

    def almost_equals(self, other: Point) -> bool:
        return eq(self.x, other.x) and eq(self.y, other.y)


@dataclass(frozen=True, slots=True)
class Segment:
    """An axis-aligned line segment, normalised so ``start <= end``."""

    start: Point
    end: Point

    def __post_init__(self) -> None:
        if not (eq(self.start.x, self.end.x) or eq(self.start.y, self.end.y)):
            raise ValueError("segment must be axis-aligned")
        if (self.end.x, self.end.y) < (self.start.x, self.start.y):
            start, end = self.end, self.start
            object.__setattr__(self, "start", start)
            object.__setattr__(self, "end", end)

    @property
    def orientation(self) -> Orientation:
        return Orientation.VERTICAL if eq(self.start.x, self.end.x) else Orientation.HORIZONTAL

    @property
    def length(self) -> float:
        return abs(self.end.x - self.start.x) + abs(self.end.y - self.start.y)


@dataclass(frozen=True, slots=True)
class Rectangle:
    """Axis-aligned rectangle anchored at its bottom-left corner ``(x, y)``; y grows upwards.

    ``id`` is an optional label used in scene analysis; it does not take part in
    equality, so two rectangles with the same geometry compare equal.
    """

    x: float
    y: float
    width: float
    height: float
    id: str | None = field(default=None, compare=False)

    def __post_init__(self) -> None:
        values = (self.x, self.y, self.width, self.height)
        if not all(math.isfinite(v) for v in values):
            raise ValueError("rectangle coordinates must be finite numbers")
        if self.width <= 0 or self.height <= 0:
            raise ValueError("rectangle width and height must be positive")

    @classmethod
    def from_corners(
        cls, x1: float, y1: float, x2: float, y2: float, id: str | None = None
    ) -> Rectangle:
        """Build a rectangle from any two opposite corners."""
        return cls(min(x1, x2), min(y1, y2), abs(x2 - x1), abs(y2 - y1), id=id)

    @property
    def left(self) -> float:
        return self.x

    @property
    def right(self) -> float:
        return self.x + self.width

    @property
    def bottom(self) -> float:
        return self.y

    @property
    def top(self) -> float:
        return self.y + self.height

    @property
    def area(self) -> float:
        return self.width * self.height

    def sides(self) -> dict[Side, Segment]:
        tl, tr = Point(self.left, self.top), Point(self.right, self.top)
        bl, br = Point(self.left, self.bottom), Point(self.right, self.bottom)
        return {
            Side.LEFT: Segment(tl, bl),
            Side.RIGHT: Segment(tr, br),
            Side.TOP: Segment(tl, tr),
            Side.BOTTOM: Segment(bl, br),
        }

    def same_geometry(self, other: Rectangle) -> bool:
        """Equal geometry within tolerance."""
        return (
            eq(self.left, other.left)
            and eq(self.right, other.right)
            and eq(self.top, other.top)
            and eq(self.bottom, other.bottom)
        )

    def covers(self, other: Rectangle) -> bool:
        """``other`` lies inside this rectangle, boundary included (closed containment)."""
        return (
            le(self.left, other.left)
            and le(other.right, self.right)
            and le(self.bottom, other.bottom)
            and le(other.top, self.top)
        )

    def interiors_overlap(self, other: Rectangle) -> bool:
        """The open interiors share a region of positive area."""
        return lt(max(self.left, other.left), min(self.right, other.right)) and lt(
            max(self.bottom, other.bottom), min(self.top, other.top)
        )
