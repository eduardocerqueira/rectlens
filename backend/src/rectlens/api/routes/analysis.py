from fastapi import APIRouter

from rectlens.api.schemas import PairAnalysisOut, PairRequest
from rectlens.core import analyze
from rectlens.log import get_logger

router = APIRouter(tags=["analysis"])
log = get_logger("api.analysis")


@router.post("/analyze", summary="Classify a pair of rectangles")
def analyze_pair(request: PairRequest) -> PairAnalysisOut:
    """Return every relation between `a` and `b`: intersection (with points),
    containment and adjacency (proper, sub-line or partial)."""
    result = analyze(request.a.to_core(), request.b.to_core())
    log.info("pair analysed: %s", [r.value for r in result.relations])
    return PairAnalysisOut.model_validate(result)
