from rectlens.api.schemas import RectangleIn
from rectlens.services.analysis import (
    analyze_pair,
    analyze_rectangles,
    describe_pair,
    describe_scene,
)


def rect(rid: str, x: float, y: float, w: float, h: float) -> RectangleIn:
    return RectangleIn(id=rid, x=x, y=y, width=w, height=h)


def test_describe_pair_mentions_every_fact() -> None:
    text = describe_pair(analyze_pair(rect("A", 0, 0, 14, 10), rect("B", 0, 3, 4, 4)))
    assert text == (
        "A–B: containment, adjacency (sub-line); A contains B; "
        "A.left and B.left share (0, 3)–(0, 7)"
    )


def test_describe_scene_skips_separate_pairs_by_default() -> None:
    scene = analyze_rectangles([rect("A", 0, 0, 1, 1), rect("B", 5, 5, 1, 1)], 10)
    assert describe_scene(scene) == "2 rectangles, 1 pairs (separate: 1)."
    assert "A–B: separate" in describe_scene(scene, include_separate=True)
