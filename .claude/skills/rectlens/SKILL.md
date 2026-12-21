---
name: rectlens
description: Classify axis-aligned rectangles (intersection with crossing points, containment, adjacency proper/sub-line/partial) with the rectlens API, MCP server or CLI. Use when the user asks how rectangles, boxes, bounding boxes, layout regions or UI elements relate, overlap, touch, nest or share sides, or wants example rectangle scenes.
---

# rectlens

rectlens is a deterministic geometry engine. Use it for rectangle relations instead of reasoning about coordinates yourself.

## Input

A rectangle is `{"id": "A", "x": 0, "y": 0, "width": 14, "height": 10}`.
- `(x, y)` is the bottom-left corner and y grows upwards (mathematical coordinates).
- `width` and `height` must be > 0.
- `id` is optional. Without one, rectangles become `R1`, `R2`… by position.

Convert other formats before calling. Corners `(x1, y1, x2, y2)` become `x = min(x1, x2)` and `width = |x2 - x1|`, and likewise for y and height.

## How to call it, in order of preference

1. **MCP tools**, when the `rectlens` MCP server is connected (`.mcp.json` points at `http://127.0.0.1:8000/mcp`):
   - `analyze_scene(rectangles)` classifies every pair and returns structured output.
   - `describe_scene(rectangles)` returns a plain-English summary to show the user.
   - `analyze_pair(a, b)` classifies one pair.
   - `generate_rectangles(count, scenario, seed)` makes example scenes. The scenarios are `random`, `containment`, `intersection`, `adjacency` and `mixed`.
   - The resource `rectlens://definitions` holds the formal definitions.
2. **CLI**:
   - `rectlens analyze A=0,0,14,10 B=12,4,7,2`
   - `rectlens --json scene file.json`
   - `rectlens generate -n 6 -s mixed | rectlens scene -`
3. **REST**: `POST /api/v1/analyze` with `{a, b}`, or `POST /api/v1/analyze/scene` with `{rectangles: [...]}`.

If nothing answers, start the server with `./scripts/run.sh` (or `rectlens serve`, or `docker run -p 8000:8000 rectlens`).

## Reading results

`relations` is **multi-label**. Report every label, not just the first:

| Label | Meaning |
|---|---|
| `intersection` | The interiors overlap and neither rectangle contains the other. `intersection.points` lists where the sides cross |
| `containment` | One rectangle lies inside the other, touching allowed. `containment.container` is `"a"` or `"b"` |
| `adjacency` | A side segment is shared. `adjacency.kind` is `proper` (equal sides), `sub-line` (one side lies within the other) or `partial`. `adjacency.shared` lists the segments |
| `identical` | Same geometry |
| `separate` | No relation. Touching only at a corner counts as separate |

For a whole scene, summarise each rectangle from `summaries` (contains, contained_by, intersects, adjacent_to), then list the notable pairs. Quote the coordinates of intersection points and shared segments when they matter.
