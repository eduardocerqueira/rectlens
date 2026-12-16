"""Pure, dependency-free rectangle geometry and relation algorithms."""

from rectlens.core.generate import Scenario, generate
from rectlens.core.geometry import EPS, Orientation, Point, Rectangle, Segment, Side
from rectlens.core.relations import (
    AdjacencyKind,
    AdjacencyResult,
    ContainmentResult,
    IntersectionResult,
    PairAnalysis,
    RectangleSummary,
    Relation,
    SceneAnalysis,
    SharedSide,
    adjacency,
    analyze,
    analyze_scene,
    boundary_points,
    containment,
    intersection,
)

__all__ = [
    "EPS",
    "AdjacencyKind",
    "AdjacencyResult",
    "ContainmentResult",
    "IntersectionResult",
    "Orientation",
    "PairAnalysis",
    "Point",
    "Rectangle",
    "RectangleSummary",
    "Relation",
    "Scenario",
    "SceneAnalysis",
    "Segment",
    "SharedSide",
    "Side",
    "adjacency",
    "analyze",
    "analyze_scene",
    "boundary_points",
    "containment",
    "generate",
    "intersection",
]
