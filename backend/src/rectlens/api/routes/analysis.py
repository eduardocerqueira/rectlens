from fastapi import APIRouter

from rectlens.api.schemas import PairAnalysisOut, PairRequest, SceneAnalysisOut, SceneRequest
from rectlens.config import SettingsDep
from rectlens.log import get_logger
from rectlens.services import analysis

router = APIRouter(prefix="/analyze", tags=["analysis"])
log = get_logger("api.analysis")


@router.post("", summary="Classify a pair of rectangles")
def analyze_pair(request: PairRequest) -> PairAnalysisOut:
    """Return every relation between `a` and `b`: intersection (with points),
    containment and adjacency (proper, sub-line or partial)."""
    result = analysis.analyze_pair(request.a, request.b)
    log.info("pair analysed: %s", [r.value for r in result.relations])
    return result


@router.post("/scene", summary="Classify every pair among N rectangles")
def analyze_scene(request: SceneRequest, settings: SettingsDep) -> SceneAnalysisOut:
    """Return the multi-label analysis of all n·(n-1)/2 pairs, a per-rectangle
    summary and totals per relation. Rectangles without `id` become `R1`, `R2`…"""
    result = analysis.analyze_rectangles(request.rectangles, settings.max_scene_rectangles)
    log.info("scene analysed: %d rectangles, %d pairs", len(result.rectangles), len(result.pairs))
    return result
