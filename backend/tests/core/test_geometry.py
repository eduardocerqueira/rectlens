import math

import pytest

from rectlens.core import Orientation, Point, Rectangle, Segment, Side


def test_rectangle_edges_and_area() -> None:
    # (x, y) is the bottom-left corner and y grows upwards.
    r = Rectangle(2, 3, 4, 5)
    assert (r.left, r.right, r.bottom, r.top, r.area) == (2, 6, 3, 8, 20)


@pytest.mark.parametrize(
    ("width", "height"),
    [(0, 1), (1, 0), (-1, 1), (1, -2)],
    ids=["zero-w", "zero-h", "neg-w", "neg-h"],
)
def test_rectangle_rejects_non_positive_size(width: float, height: float) -> None:
    with pytest.raises(ValueError, match="positive"):
        Rectangle(0, 0, width, height)


@pytest.mark.parametrize("bad", [math.nan, math.inf, -math.inf])
def test_rectangle_rejects_non_finite(bad: float) -> None:
    with pytest.raises(ValueError, match="finite"):
        Rectangle(bad, 0, 1, 1)


def test_from_corners_normalises_any_corner_order() -> None:
    assert Rectangle.from_corners(10, 8, 2, 3) == Rectangle(2, 3, 8, 5)


def test_id_does_not_affect_equality() -> None:
    assert Rectangle(0, 0, 1, 1, id="A") == Rectangle(0, 0, 1, 1, id="B")


def test_sides() -> None:
    sides = Rectangle(0, 0, 4, 2).sides()
    assert sides[Side.LEFT] == Segment(Point(0, 0), Point(0, 2))
    assert sides[Side.BOTTOM] == Segment(Point(0, 0), Point(4, 0))
    assert sides[Side.TOP] == Segment(Point(0, 2), Point(4, 2))
    assert sides[Side.TOP].orientation is Orientation.HORIZONTAL
    assert sides[Side.RIGHT].orientation is Orientation.VERTICAL


def test_segment_is_normalised_and_measured() -> None:
    s = Segment(Point(5, 1), Point(2, 1))
    assert (s.start, s.end, s.length) == (Point(2, 1), Point(5, 1), 3)


def test_segment_must_be_axis_aligned() -> None:
    with pytest.raises(ValueError, match="axis-aligned"):
        Segment(Point(0, 0), Point(1, 1))
