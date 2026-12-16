"""Relation algorithms, covering every scenario diagrammed in the exercise appendices
plus the edge cases documented in docs/algorithms.md."""

import pytest

from rectlens.core import (
    AdjacencyKind,
    Point,
    Rectangle,
    Relation,
    Side,
    adjacency,
    analyze,
    boundary_points,
    containment,
    intersection,
)

R = Rectangle
INT, CON, ADJ, IDN, SEP = (
    Relation.INTERSECTION,
    Relation.CONTAINMENT,
    Relation.ADJACENCY,
    Relation.IDENTICAL,
    Relation.SEPARATE,
)

BIG = R(0, 0, 14, 10)

# (id, a, b, expected relations, expected adjacency kind)
SCENARIOS = [
    # Appendix 1: intersection
    ("app1-intersection", R(0, 0, 26, 10), R(11, 4, 14, 10), (INT,), None),
    ("app1-no-intersection", R(0, 0, 10, 10), R(12, 0, 10, 10), (SEP,), None),
    # Appendix 2: containment
    ("app2-containment", BIG, R(3, 2, 5, 3), (CON,), None),
    ("app2-no-containment", BIG, R(16, 4, 7, 2), (SEP,), None),
    ("app2-intersection-no-containment", BIG, R(12, 4, 7, 2), (INT,), None),
    # Appendix 3: adjacency
    ("app3-sub-line", BIG, R(14, 3, 10, 3), (ADJ,), AdjacencyKind.SUB_LINE),
    ("app3-proper", BIG, R(14, 0, 6, 10), (ADJ,), AdjacencyKind.PROPER),
    ("app3-partial", R(0, 4, 14, 10), R(14, 0, 6, 10), (ADJ,), AdjacencyKind.PARTIAL),
    ("app3-not-adjacent", BIG, R(16, 4, 7, 2), (SEP,), None),
    # Edge cases
    ("identical", BIG, R(0, 0, 14, 10), (IDN, ADJ), AdjacencyKind.PROPER),
    ("corner-touch", R(0, 0, 10, 10), R(10, 10, 5, 5), (SEP,), None),
    ("inner-touching-side", BIG, R(0, 3, 4, 4), (CON, ADJ), AdjacencyKind.SUB_LINE),
    ("inner-in-corner", BIG, R(0, 0, 4, 4), (CON, ADJ), AdjacencyKind.SUB_LINE),
    ("inner-full-width-on-top", BIG, R(0, 0, 14, 3), (CON, ADJ), AdjacencyKind.PROPER),
    ("cross", R(0, 4, 20, 4), R(8, 0, 4, 20), (INT,), None),
    ("overlap-sharing-sides", R(0, 0, 10, 10), R(5, 0, 10, 10), (INT, ADJ), AdjacencyKind.PARTIAL),
    ("float-tolerance", R(0, 0, 0.1 + 0.2, 1), R(0.3, 0, 1, 1), (ADJ,), AdjacencyKind.PROPER),
]


@pytest.mark.parametrize(
    ("a", "b", "relations", "kind"),
    [s[1:] for s in SCENARIOS],
    ids=[s[0] for s in SCENARIOS],
)
def test_relations(
    a: Rectangle, b: Rectangle, relations: tuple[Relation, ...], kind: AdjacencyKind | None
) -> None:
    result = analyze(a, b)
    assert result.relations == relations
    assert result.adjacency.kind == kind


@pytest.mark.parametrize(("a", "b"), [s[1:3] for s in SCENARIOS], ids=[s[0] for s in SCENARIOS])
def test_relations_are_symmetric(a: Rectangle, b: Rectangle) -> None:
    ab, ba = analyze(a, b), analyze(b, a)
    assert ab.relations == ba.relations
    assert ab.intersection == ba.intersection
    assert ab.adjacency.kind == ba.adjacency.kind


def test_intersection_points_where_b_crosses_bottom_side() -> None:
    result = intersection(R(0, 0, 26, 10), R(11, 4, 14, 10))
    assert result.intersects
    assert result.points == (Point(11, 10), Point(25, 10))


def test_intersection_points_of_a_cross() -> None:
    result = intersection(R(0, 4, 20, 4), R(8, 0, 4, 20))
    assert result.points == (Point(8, 4), Point(8, 8), Point(12, 4), Point(12, 8))


def test_no_intersection_reports_no_points() -> None:
    assert intersection(R(0, 0, 1, 1), R(5, 5, 1, 1)).points == ()


def test_containment_reports_the_container() -> None:
    inner = R(3, 2, 5, 3)
    assert containment(BIG, inner).container == "a"
    assert containment(inner, BIG).container == "b"
    assert not containment(BIG, R(0, 0, 14, 10)).contains


def test_adjacency_reports_shared_segment_and_sides() -> None:
    result = adjacency(R(0, 4, 14, 10), R(14, 0, 6, 10))
    (shared,) = result.shared
    assert (shared.side_a, shared.side_b) == (Side.RIGHT, Side.LEFT)
    assert (shared.segment.start, shared.segment.end) == (Point(14, 4), Point(14, 10))


def test_adjacency_kind_is_strongest_shared_side() -> None:
    # Top sides are equal (proper); left/right lie on the container's sides (sub-line).
    result = adjacency(BIG, R(0, 0, 14, 3))
    kinds = {s.kind for s in result.shared}
    assert kinds == {AdjacencyKind.PROPER, AdjacencyKind.SUB_LINE}
    assert result.kind is AdjacencyKind.PROPER


def test_corner_touch_exposes_boundary_point_only() -> None:
    result = analyze(R(0, 0, 10, 10), R(10, 10, 5, 5))
    assert result.relations == (SEP,)
    assert result.boundary_points == (Point(10, 10),)


def test_boundary_points_are_deduplicated() -> None:
    points = boundary_points(R(0, 0, 10, 10), R(0, 0, 10, 10))
    assert len(points) == 4
