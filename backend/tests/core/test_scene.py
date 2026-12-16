import pytest

from rectlens.core import AdjacencyKind, Rectangle, Relation, analyze_scene

# R1 big; R2 inside touching R1's left; R3 crossing R1's right; R4 on R1's bottom; R5 far away.
SCENE = [
    Rectangle(0, 0, 20, 20),
    Rectangle(0, 5, 5, 5),
    Rectangle(18, 8, 6, 4),
    Rectangle(15, 20, 10, 5),
    Rectangle(100, 100, 5, 5),
]


def relations_by_pair() -> dict[tuple[str | None, str | None], tuple[Relation, ...]]:
    return {(p.a.id, p.b.id): p.relations for p in analyze_scene(SCENE).pairs}


def test_every_pair_is_classified() -> None:
    result = analyze_scene(SCENE)
    assert len(result.pairs) == 10
    assert all(p.relations for p in result.pairs)


def test_scene_mixes_inside_side_crossing_and_outside() -> None:
    rel = relations_by_pair()
    assert rel["R1", "R2"] == (Relation.CONTAINMENT, Relation.ADJACENCY)
    assert rel["R1", "R3"] == (Relation.INTERSECTION,)
    assert rel["R1", "R4"] == (Relation.ADJACENCY,)
    assert rel["R1", "R5"] == (Relation.SEPARATE,)
    assert rel["R2", "R3"] == (Relation.SEPARATE,)


def test_scene_adjacency_kinds() -> None:
    pairs = {(p.a.id, p.b.id): p for p in analyze_scene(SCENE).pairs}
    assert pairs["R1", "R2"].adjacency.kind is AdjacencyKind.SUB_LINE
    assert pairs["R1", "R4"].adjacency.kind is AdjacencyKind.PARTIAL


def test_per_rectangle_summary() -> None:
    summary = {s.id: s for s in analyze_scene(SCENE).summaries}
    assert summary["R1"].contains == ("R2",)
    assert summary["R2"].contained_by == ("R1",)
    assert summary["R1"].intersects == ("R3",)
    assert summary["R1"].adjacent_to == ("R2", "R4")
    assert summary["R5"].adjacent_to == ()


def test_totals() -> None:
    totals = analyze_scene(SCENE).totals
    assert totals[Relation.CONTAINMENT] == 1
    assert totals[Relation.INTERSECTION] == 1
    assert totals[Relation.ADJACENCY] == 2
    assert totals[Relation.SEPARATE] == 7


def test_identical_rectangles_are_linked() -> None:
    summary = {
        s.id: s for s in analyze_scene([Rectangle(0, 0, 1, 1), Rectangle(0, 0, 1, 1)]).summaries
    }
    assert summary["R1"].identical_to == ("R2",)


def test_explicit_ids_are_kept_and_must_be_unique() -> None:
    result = analyze_scene([Rectangle(0, 0, 1, 1, id="a"), Rectangle(5, 5, 1, 1)])
    assert [r.id for r in result.rectangles] == ["a", "R2"]
    with pytest.raises(ValueError, match="unique"):
        analyze_scene([Rectangle(0, 0, 1, 1, id="x"), Rectangle(5, 5, 1, 1, id="x")])


def test_empty_and_single_scenes() -> None:
    assert analyze_scene([]).pairs == ()
    assert analyze_scene([Rectangle(0, 0, 1, 1)]).pairs == ()
