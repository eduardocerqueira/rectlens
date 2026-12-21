# Algorithms

The geometry engine lives in [`backend/src/rectlens/core`](../backend/src/rectlens/core). It is pure Python with no dependencies. The UI, CLI, MCP and A2A all reach it through the API.

To try them from Python, see [development](development.md#use-the-engine-from-python).

## The rectangle entity

`Rectangle(x, y, width, height, id=None)` is axis-aligned and anchored at its bottom-left corner. It follows mathematical coordinates, so `y` grows upwards:

```
(x, y+h) ───────── top ─────────── (x+w, y+h)
  │                                   │
 left                               right
  │                                   │
(x, y) ─────────── bottom ───────── (x+w, y)
```

- `width` and `height` must be positive and every value finite; anything else raises `ValueError`.
- `Rectangle.from_corners(x1, y1, x2, y2)` accepts any two opposite corners.
- `id` labels rectangles in a scene and does not take part in equality.
- Every comparison uses an absolute tolerance `EPS = 1e-9`, so `0.1 + 0.2` meets `0.3`.
- The algorithms only compare min/max values, so a y-down (screen) system gives the same results. Only the side names (`top`/`bottom`) swap.

## Relations are multi-label

`analyze(a, b)` runs every algorithm and returns **all** relations that hold:

| Relation | Holds when |
|---|---|
| `intersection` | the interiors overlap and neither rectangle contains the other |
| `containment` | one rectangle lies wholly inside the other, boundary included, and they are not identical |
| `adjacency` | a side of A and a side of B are collinear and share a segment of positive length |
| `identical` | both rectangles have the same geometry |
| `separate` | none of the above (every pair always gets at least one label) |

A pair can carry several labels. An inner rectangle touching its container's side is `containment` + `adjacency (sub-line)`. Two rectangles that overlap and also share part of a side are `intersection` + `adjacency (partial)`.

## 1. Intersection

```
┌──────────────┐
│ A        ┌───┼───┐
│          │   │   │   points: (14,4), (14,6)
│          └───┼───┘
└──────────────┘
```

1. **Decide.** The interiors overlap when `max(left) < min(right)` and `max(bottom) < min(top)`. The pair intersects when the interiors overlap and neither rectangle contains the other.
2. **Points.** Each of A's 4 sides is checked against each perpendicular side of B. A vertical side `x = c, y ∈ [y1, y2]` meets a horizontal side `y = d, x ∈ [x1, x2]` at `(c, d)` when `x1 ≤ c ≤ x2` and `y1 ≤ d ≤ y2`. The points are de-duplicated and sorted.

Collinear overlaps contain infinitely many points, so they are reported as adjacency segments instead. A partial overlap always yields at least 2 points; a cross shape yields 4.

## 2. Containment

B is contained in A when `A.left ≤ B.left`, `B.right ≤ A.right`, `A.bottom ≤ B.bottom` and `B.top ≤ A.top`. This is closed containment: B may touch A's sides. The result reports which rectangle of the pair is the container (`"a"` or `"b"`). Identical rectangles are labelled `identical`, not `containment`.

## 3. Adjacency

Every same-orientation pair of sides (A's vertical sides × B's vertical sides, and likewise horizontal) is checked for a collinear overlap of positive length. Each overlap is classified:

| Kind | Rule | Example |
|---|---|---|
| **proper** | the two sides are exactly equal | `[0..10]` and `[0..10]` |
| **sub-line** | one side lies wholly on the other side | `[3..6]` on `[0..10]` |
| **partial** | the sides only overlap in part | `[4..14]` and `[0..10]` |

The result lists every shared segment, with the sides involved and its kind. The overall `kind` is the strongest one found: proper > sub-line > partial.

## Edge cases

| Case | Result |
|---|---|
| Identical rectangles | `identical` + `adjacency (proper)` on all 4 sides |
| Inner rectangle touching a side | `containment` + `adjacency (sub-line)` |
| Inner rectangle spanning the full width on a side | `containment` + `adjacency (proper)` |
| Overlap sharing part of a side | `intersection` + `adjacency (partial)` |
| Corners touching only | `separate`; the single touching point is still in `boundary_points` |
| Zero, negative or non-finite size | rejected (`ValueError`, or HTTP 422 from the API) |

`boundary_points` is always returned. It lists every point where perpendicular sides meet, whatever the relation, which makes the classification easy to inspect.

## Scenes: classifying every rectangle

`analyze_scene(rectangles)` classifies **every pair** among N rectangles, which is N·(N−1)/2 pairs. Rectangles without an `id` are labelled `R1`, `R2`… by position. It returns:

- `pairs`: the full multi-label `analyze` result for each pair;
- `summaries`: for each rectangle, what it `contains`, is `contained_by`, `intersects`, is `adjacent_to` and is `identical_to`;
- `totals`: the number of pairs per relation.

## Complexity

- **One pair:** O(1), with 16 side-pair checks per algorithm.
- **One scene:** O(n²). That's fine at canvas scale, and the API caps the size with `RECTLENS_MAX_SCENE_RECTANGLES`, default 500. A sweep-line over the x-intervals would bring large scenes down to O(n log n + k).

## Tests

[`backend/tests/core`](../backend/tests/core) parametrizes every scenario diagrammed in the exercise appendices plus the edge cases above. A second test checks that every relation is symmetric under `analyze(a, b)` ↔ `analyze(b, a)`.
