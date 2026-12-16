"""Analysis use cases. REST routes, MCP tools and the A2A agent all call these, so
every interface returns the same results and enforces the same limits."""

from rectlens.api.schemas import (
    GenerateOut,
    GenerateRequest,
    PairAnalysisOut,
    RectangleIn,
    RectangleOut,
    SceneAnalysisOut,
)
from rectlens.core import Relation, analyze, analyze_scene, generate
from rectlens.services import monitoring


def analyze_pair(a: RectangleIn, b: RectangleIn) -> PairAnalysisOut:
    with monitoring.timed() as t:
        pair = PairAnalysisOut.model_validate(analyze(a.to_core(), b.to_core()))
    relations = {r.value: 1 for r in pair.relations}
    monitoring.record(
        "analyses", kind="pair", rectangles=2, pairs=1, duration_ms=t["ms"], **relations
    )
    return pair


def analyze_rectangles(rectangles: list[RectangleIn], max_rectangles: int) -> SceneAnalysisOut:
    if len(rectangles) > max_rectangles:
        raise ValueError(f"a scene accepts at most {max_rectangles} rectangles")
    with monitoring.timed() as t:
        scene = SceneAnalysisOut.model_validate(analyze_scene([r.to_core() for r in rectangles]))
    monitoring.record(
        "analyses",
        kind="scene",
        rectangles=len(scene.rectangles),
        pairs=len(scene.pairs),
        duration_ms=t["ms"],
        **{r.value: n for r, n in scene.totals.items()},
    )
    return scene


def generate_rectangles(request: GenerateRequest) -> GenerateOut:
    with monitoring.timed() as t:
        rects = generate(
            request.count,
            request.scenario,
            width=request.width,
            height=request.height,
            grid=request.grid,
            seed=request.seed,
        )
    monitoring.record(
        "analyses",
        kind=f"generate:{request.scenario.value}",
        rectangles=len(rects),
        pairs=0,
        duration_ms=t["ms"],
    )
    return GenerateOut(rectangles=[RectangleOut.model_validate(r) for r in rects])


def _fmt(n: float) -> str:
    return f"{n:g}"


def describe_pair(pair: PairAnalysisOut) -> str:
    """One line in plain English, e.g. ``A–B: containment, adjacency (sub-line); A contains B``."""
    a, b = pair.a.id or "A", pair.b.id or "B"
    labels = [
        f"adjacency ({pair.adjacency.kind})" if r is Relation.ADJACENCY else r.value
        for r in pair.relations
    ]
    facts: list[str] = []
    if pair.containment.contains:
        outer, inner = (a, b) if pair.containment.container == "a" else (b, a)
        facts.append(f"{outer} contains {inner}")
    if pair.intersection.intersects:
        pts = " ".join(f"({_fmt(p.x)}, {_fmt(p.y)})" for p in pair.intersection.points)
        facts.append(f"sides cross at {pts}")
    for s in pair.adjacency.shared:
        start, end = s.segment.start, s.segment.end
        facts.append(
            f"{a}.{s.side_a.value} and {b}.{s.side_b.value} share "
            f"({_fmt(start.x)}, {_fmt(start.y)})–({_fmt(end.x)}, {_fmt(end.y)})"
        )
    return f"{a}–{b}: {', '.join(labels)}" + (f"; {'; '.join(facts)}" if facts else "")


def describe_scene(scene: SceneAnalysisOut, include_separate: bool = False) -> str:
    """Multi-line summary: totals, then one line per related pair."""
    totals = ", ".join(f"{k.value}: {v}" for k, v in scene.totals.items() if v)
    lines = [f"{len(scene.rectangles)} rectangles, {len(scene.pairs)} pairs ({totals})."]
    lines += [
        f"- {describe_pair(p)}"
        for p in scene.pairs
        if include_separate or p.relations != [Relation.SEPARATE]
    ]
    return "\n".join(lines)
