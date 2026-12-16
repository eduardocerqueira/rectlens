"""Rectangle generators for demos, the UI "Generate N" form and tests.

Every coordinate is a multiple of ``grid`` so shapes line up on the canvas grid and
shared sides are exact.
"""

from __future__ import annotations

import random
from enum import StrEnum

from rectlens.core.geometry import Rectangle


class Scenario(StrEnum):
    RANDOM = "random"
    CONTAINMENT = "containment"
    INTERSECTION = "intersection"
    ADJACENCY = "adjacency"
    MIXED = "mixed"


def generate(
    count: int,
    scenario: Scenario = Scenario.RANDOM,
    *,
    width: int = 1200,
    height: int = 800,
    grid: int = 10,
    seed: int | None = None,
) -> list[Rectangle]:
    """Generate ``count`` rectangles inside a ``width`` x ``height`` canvas.

    * random: independent rectangles anywhere on the canvas;
    * containment: a chain of nested rectangles;
    * intersection: a chain where each rectangle partially overlaps the previous one;
    * adjacency: a chain where each rectangle shares a side with the previous one;
    * mixed: groups of the three scenarios above, side by side.
    """
    if count < 0:
        raise ValueError("count must be >= 0")
    rng = random.Random(seed)
    cells = (width // grid, height // grid)
    builders = {
        Scenario.RANDOM: _random,
        Scenario.CONTAINMENT: _nested,
        Scenario.INTERSECTION: _overlapping,
        Scenario.ADJACENCY: _adjacent,
    }
    if scenario is Scenario.MIXED:
        kinds = [Scenario.CONTAINMENT, Scenario.INTERSECTION, Scenario.ADJACENCY]
        sizes = [count // 3 + (1 if i < count % 3 else 0) for i in range(3)]
        lane = cells[0] // 3
        cells_list: list[tuple[int, int, int, int]] = []
        for i, (kind, n) in enumerate(zip(kinds, sizes, strict=True)):
            cells_list += [
                (x + i * lane, y, w, h) for x, y, w, h in builders[kind](rng, n, (lane, cells[1]))
            ]
    else:
        cells_list = builders[scenario](rng, count, cells)
    return [
        Rectangle(x * grid, y * grid, w * grid, h * grid, id=f"R{i}")
        for i, (x, y, w, h) in enumerate(cells_list, start=1)
    ]


Cells = tuple[int, int]
Box = tuple[int, int, int, int]


def _random(rng: random.Random, count: int, cells: Cells) -> list[Box]:
    cw, ch = cells
    boxes = []
    for _ in range(count):
        w, h = rng.randint(4, max(4, cw // 4)), rng.randint(3, max(3, ch // 4))
        boxes.append((rng.randint(0, max(0, cw - w)), rng.randint(0, max(0, ch - h)), w, h))
    return boxes


def _nested(rng: random.Random, count: int, cells: Cells) -> list[Box]:
    cw, ch = cells
    x, y, w, h = 1, 1, max(4, cw - 2), max(4, ch - 2)
    boxes = []
    for _ in range(count):
        boxes.append((x, y, w, h))
        # Shrink by at least 2 cells per axis; touching a side (0 margin) is allowed.
        nw, nh = (
            max(1, w - rng.randint(2, max(2, w // 3))),
            max(1, h - rng.randint(2, max(2, h // 3))),
        )
        x, y = x + rng.randint(0, w - nw), y + rng.randint(0, h - nh)
        w, h = nw, nh
    return boxes


def _overlapping(rng: random.Random, count: int, cells: Cells) -> list[Box]:
    cw, ch = cells
    w, h = max(4, cw // (count + 1) * 2), max(4, ch // 3)
    step, top = max(1, w // 2), rng.randint(0, max(0, ch - h - h // 3))
    # Shift by half a width and zig-zag vertically: each box crosses the previous one.
    return [(min(i * step, max(0, cw - w)), top + (i % 2) * (h // 3), w, h) for i in range(count)]


def _adjacent(rng: random.Random, count: int, cells: Cells) -> list[Box]:
    cw, ch = cells
    w = max(2, cw // max(1, count))
    base_h = max(4, ch // 3)
    top = (ch - base_h) // 2
    boxes = []
    for i in range(count):
        # Vary height/offset so the shared sides are proper, sub-line or partial.
        h = base_h - rng.choice((0, base_h // 3))
        offset = rng.choice((0, base_h // 4, -base_h // 4))
        boxes.append((i * w, max(0, top + offset), w, h))
    return boxes
