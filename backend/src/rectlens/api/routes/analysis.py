from fastapi import APIRouter

from rectlens.api.schemas import PairAnalysisOut, PairRequest, SceneAnalysisOut, SceneRequest
from rectlens.config import SettingsDep
from rectlens.core import analyze, analyze_scene
from rectlens.log import get_logger

router = APIRouter(prefix="/analyze", tags=["analysis"])
log = get_logger("api.analysis")


@router.post("", summary="Classify a pair of rectangles")
def analyze_pair(request: PairRequest) -> PairAnalysisOut:
    """Return every relation between `a` and `b`: intersection (with points),
    containment and adjacency (proper, sub-line or partial)."""
    result = analyze(request.a.to_core(), request.b.to_core())
    log.info("pair analysed: %s", [r.value for r in result.relations])
    return PairAnalysisOut.model_validate(result)


@router.post("/scene", summary="Classify every pair among N rectangles")
def analyze_scene_route(request: SceneRequest, settings: SettingsDep) -> SceneAnalysisOut:
    """Return the multi-label analysis of all n·(n-1)/2 pairs, a per-rectangle
    summary and totals per relation. Rectangles without `id` become `R1`, `R2`…"""
    if len(request.rectangles) > settings.max_scene_rectangles:
        raise ValueError(f"a scene accepts at most {settings.max_scene_rectangles} rectangles")
    result = analyze_scene([r.to_core() for r in request.rectangles])
    log.info("scene analysed: %d rectangles, %d pairs", len(result.rectangles), len(result.pairs))
    return SceneAnalysisOut.model_validate(result)
