import itertools

import pytest

from rectlens.core import Relation, Scenario, analyze, generate

SMALL = {"width": 400, "height": 300, "grid": 10, "seed": 7}


@pytest.mark.parametrize("scenario", list(Scenario))
@pytest.mark.parametrize("count", [1, 2, 5, 9])
def test_generates_count_grid_aligned_rectangles(scenario: Scenario, count: int) -> None:
    rects = generate(count, scenario, **SMALL)
    assert len(rects) == count
    assert [r.id for r in rects] == [f"R{i}" for i in range(1, count + 1)]
    assert all(v % 10 == 0 for r in rects for v in (r.x, r.y, r.width, r.height))


@pytest.mark.parametrize(
    ("scenario", "relation"),
    [
        (Scenario.CONTAINMENT, Relation.CONTAINMENT),
        (Scenario.INTERSECTION, Relation.INTERSECTION),
        (Scenario.ADJACENCY, Relation.ADJACENCY),
    ],
)
@pytest.mark.parametrize("seed", range(5))
def test_chain_scenarios_link_consecutive_rectangles(
    scenario: Scenario, relation: Relation, seed: int
) -> None:
    rects = generate(5, scenario, width=1200, height=800, seed=seed)
    for a, b in itertools.pairwise(rects):
        assert relation in analyze(a, b).relations


def test_seed_makes_output_reproducible() -> None:
    assert generate(6, Scenario.MIXED, seed=1) == generate(6, Scenario.MIXED, seed=1)


def test_negative_count_is_rejected() -> None:
    with pytest.raises(ValueError, match="count"):
        generate(-1)
