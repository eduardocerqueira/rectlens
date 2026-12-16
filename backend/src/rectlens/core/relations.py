"""Spatial relations between axis-aligned rectangles.

Relations are multi-label: a pair can be, for example, both *containment* and
*adjacency* (an inner rectangle touching its container's side). Every pair gets
at least one label; pairs without any relation are labelled *separate*.
See ``docs/algorithms.md`` for the formal definitions and edge cases.
"""

from __future__ import annotations

from dataclasses import dataclass
from enum import StrEnum
from itertools import combinations
from typing import Literal

from rectlens.core.geometry import Orientation, Point, Rectangle, Segment, Side, eq, le, lt


class Relation(StrEnum):
    INTERSECTION = "intersection"
    CONTAINMENT = "containment"
    ADJACENCY = "adjacency"
    IDENTICAL = "identical"
    SEPARATE = "separate"


class AdjacencyKind(StrEnum):
    """Adjacency flavours, declared strongest first."""

    PROPER = "proper"
    SUB_LINE = "sub-line"
    PARTIAL = "partial"


_KIND_RANK = {kind: rank for rank, kind in enumerate(AdjacencyKind)}

PairMember = Literal["a", "b"]


@dataclass(frozen=True, slots=True)
class IntersectionResult:
    intersects: bool
    points: tuple[Point, ...]


@dataclass(frozen=True, slots=True)
class ContainmentResult:
    contains: bool
    container: PairMember | None = None
    """Which rectangle of the pair is the container (``"a"`` or ``"b"``)."""


@dataclass(frozen=True, slots=True)
class SharedSide:
    side_a: Side
    side_b: Side
    segment: Segment
    kind: AdjacencyKind


@dataclass(frozen=True, slots=True)
class AdjacencyResult:
    adjacent: bool
    kind: AdjacencyKind | None
    shared: tuple[SharedSide, ...]


@dataclass(frozen=True, slots=True)
class PairAnalysis:
    a: Rectangle
    b: Rectangle
    relations: tuple[Relation, ...]
    intersection: IntersectionResult
    containment: ContainmentResult
    adjacency: AdjacencyResult
    boundary_points: tuple[Point, ...]
    """Every point where perpendicular sides of A and B meet, whatever the relation."""


def boundary_points(a: Rectangle, b: Rectangle) -> tuple[Point, ...]:
    """Points where a side of ``a`` meets a perpendicular side of ``b``.

    Collinear overlaps are not points (they are segments) and are reported by
    :func:`adjacency` instead. Results are de-duplicated and sorted.
    """
    found: list[Point] = []
    for sa in a.sides().values():
        for sb in b.sides().values():
            if sa.orientation == sb.orientation:
                continue
            vertical, horizontal = (sa, sb) if sa.orientation is Orientation.VERTICAL else (sb, sa)
            x, y = vertical.start.x, horizontal.start.y
            if (
                le(horizontal.start.x, x)
                and le(x, horizontal.end.x)
                and le(vertical.start.y, y)
                and le(y, vertical.end.y)
            ):
                point = Point(x, y)
                if not any(point.almost_equals(p) for p in found):
                    found.append(point)
    return tuple(sorted(found, key=lambda p: (p.x, p.y)))


def containment(a: Rectangle, b: Rectangle) -> ContainmentResult:
    """Whether one rectangle lies wholly inside the other (boundary included).

    Identical rectangles are not containment; they get the ``identical`` relation.
    """
    if a.same_geometry(b):
        return ContainmentResult(contains=False)
    if a.covers(b):
        return ContainmentResult(contains=True, container="a")
    if b.covers(a):
        return ContainmentResult(contains=True, container="b")
    return ContainmentResult(contains=False)


def intersection(a: Rectangle, b: Rectangle) -> IntersectionResult:
    """Whether the rectangles partially overlap, with the points where their sides cross.

    Partial overlap means the interiors share area and neither rectangle contains
    the other, so at least two boundary points always exist.
    """
    overlapping = (
        a.interiors_overlap(b) and not a.same_geometry(b) and not a.covers(b) and not b.covers(a)
    )
    return IntersectionResult(overlapping, boundary_points(a, b) if overlapping else ())


def _shared_segment(sa: Segment, sb: Segment) -> tuple[Segment, AdjacencyKind] | None:
    """Overlap of two collinear sides with positive length, classified by kind."""
    if sa.orientation != sb.orientation:
        return None
    vertical = sa.orientation is Orientation.VERTICAL
    fixed_a, fixed_b = (sa.start.x, sb.start.x) if vertical else (sa.start.y, sb.start.y)
    if not eq(fixed_a, fixed_b):
        return None

    def span(s: Segment) -> tuple[float, float]:
        return (s.start.y, s.end.y) if vertical else (s.start.x, s.end.x)

    (a1, a2), (b1, b2) = span(sa), span(sb)
    lo, hi = max(a1, b1), min(a2, b2)
    if not lt(lo, hi):
        return None

    if eq(a1, b1) and eq(a2, b2):
        kind = AdjacencyKind.PROPER
    elif (eq(lo, a1) and eq(hi, a2)) or (eq(lo, b1) and eq(hi, b2)):
        kind = AdjacencyKind.SUB_LINE
    else:
        kind = AdjacencyKind.PARTIAL

    segment = (
        Segment(Point(fixed_a, lo), Point(fixed_a, hi))
        if vertical
        else Segment(Point(lo, fixed_a), Point(hi, fixed_a))
    )
    return segment, kind


def adjacency(a: Rectangle, b: Rectangle) -> AdjacencyResult:
    """Whether the rectangles share at least one side segment of positive length.

    * proper: the shared sides are exactly equal;
    * sub-line: one side lies wholly on the other side;
    * partial: the sides only overlap in part.

    The overall ``kind`` is the strongest found (proper > sub-line > partial).
    """
    shared: list[SharedSide] = []
    for side_a, seg_a in a.sides().items():
        for side_b, seg_b in b.sides().items():
            match = _shared_segment(seg_a, seg_b)
            if match is not None:
                shared.append(SharedSide(side_a, side_b, *match))
    strongest = min((s.kind for s in shared), key=_KIND_RANK.__getitem__, default=None)
    return AdjacencyResult(adjacent=bool(shared), kind=strongest, shared=tuple(shared))


def analyze(a: Rectangle, b: Rectangle) -> PairAnalysis:
    """Run every algorithm on a pair and collect all applicable relation labels."""
    inter, cont, adj = intersection(a, b), containment(a, b), adjacency(a, b)
    relations: list[Relation] = []
    if a.same_geometry(b):
        relations.append(Relation.IDENTICAL)
    if cont.contains:
        relations.append(Relation.CONTAINMENT)
    if inter.intersects:
        relations.append(Relation.INTERSECTION)
    if adj.adjacent:
        relations.append(Relation.ADJACENCY)
    if not relations:
        relations.append(Relation.SEPARATE)
    return PairAnalysis(a, b, tuple(relations), inter, cont, adj, boundary_points(a, b))


@dataclass(frozen=True, slots=True)
class RectangleSummary:
    """What a single rectangle relates to, by id."""

    id: str
    contains: tuple[str, ...]
    contained_by: tuple[str, ...]
    intersects: tuple[str, ...]
    adjacent_to: tuple[str, ...]
    identical_to: tuple[str, ...]


@dataclass(frozen=True, slots=True)
class SceneAnalysis:
    rectangles: tuple[Rectangle, ...]
    pairs: tuple[PairAnalysis, ...]
    summaries: tuple[RectangleSummary, ...]
    totals: dict[Relation, int]


def _with_ids(rectangles: list[Rectangle]) -> tuple[Rectangle, ...]:
    labelled = tuple(
        r if r.id else Rectangle(r.x, r.y, r.width, r.height, id=f"R{i}")
        for i, r in enumerate(rectangles, start=1)
    )
    ids = [r.id for r in labelled]
    if len(set(ids)) != len(ids):
        raise ValueError("rectangle ids must be unique")
    return labelled


def analyze_scene(rectangles: list[Rectangle]) -> SceneAnalysis:
    """Classify every pair among ``rectangles`` (n·(n-1)/2 pairs, O(n²)).

    Rectangles without an ``id`` are labelled ``R1``, ``R2``… by position.
    """
    rects = _with_ids(rectangles)
    pairs = tuple(analyze(a, b) for a, b in combinations(rects, 2))

    links: dict[str, dict[str, list[str]]] = {
        r.id or "": {
            k: [] for k in ("contains", "contained_by", "intersects", "adjacent_to", "identical_to")
        }
        for r in rects
    }
    totals = dict.fromkeys(Relation, 0)
    for pair in pairs:
        ida, idb = pair.a.id or "", pair.b.id or ""
        for relation in pair.relations:
            totals[relation] += 1
        if pair.containment.contains:
            outer, inner = (ida, idb) if pair.containment.container == "a" else (idb, ida)
            links[outer]["contains"].append(inner)
            links[inner]["contained_by"].append(outer)
        for relation, key in (
            (Relation.INTERSECTION, "intersects"),
            (Relation.ADJACENCY, "adjacent_to"),
            (Relation.IDENTICAL, "identical_to"),
        ):
            if relation in pair.relations:
                links[ida][key].append(idb)
                links[idb][key].append(ida)

    summaries = tuple(
        RectangleSummary(id=rid, **{k: tuple(v) for k, v in rel.items()})
        for rid, rel in links.items()
    )
    return SceneAnalysis(rects, pairs, summaries, totals)
