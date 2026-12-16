from fastapi import APIRouter

from rectlens.api.schemas import GenerateOut, GenerateRequest, RectangleOut
from rectlens.core import generate

router = APIRouter(prefix="/rectangles", tags=["rectangles"])


@router.post("/generate", summary="Generate rectangles for a scenario")
def generate_rectangles(request: GenerateRequest) -> GenerateOut:
    """Generate `count` grid-aligned rectangles: random, or a chain showing
    containment, intersection or adjacency, or a mix of all three."""
    rects = generate(
        request.count,
        request.scenario,
        width=request.width,
        height=request.height,
        grid=request.grid,
        seed=request.seed,
    )
    return GenerateOut(rectangles=[RectangleOut.model_validate(r) for r in rects])
