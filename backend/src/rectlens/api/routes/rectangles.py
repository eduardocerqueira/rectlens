from fastapi import APIRouter

from rectlens.api.schemas import GenerateOut, GenerateRequest
from rectlens.services import analysis

router = APIRouter(prefix="/rectangles", tags=["rectangles"])


@router.post("/generate", summary="Generate rectangles for a scenario")
def generate_rectangles(request: GenerateRequest) -> GenerateOut:
    """Generate `count` grid-aligned rectangles: random, or a chain showing
    containment, intersection or adjacency, or a mix of all three."""
    return analysis.generate_rectangles(request)
