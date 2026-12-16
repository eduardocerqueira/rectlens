"""Plain-text relation definitions shared by the MCP resource and the LLM agents."""

DEFINITIONS = """\
# rectlens relation definitions

- intersection: the interiors overlap and neither rectangle contains the other.
  `points` lists every point where perpendicular sides meet.
- containment: B lies wholly inside A, boundary included, and B != A.
- adjacency: a side of A and a side of B are collinear and share a segment of positive
  length. proper = equal sides; sub-line = one side lies wholly on the other; partial =
  the sides only overlap in part.
- identical: same geometry (also proper adjacency on all four sides).
- separate: none of the above. Corner-only touching is separate.

Relations combine, e.g. containment + adjacency (sub-line) for an inner rectangle that
touches its container's side.
"""
