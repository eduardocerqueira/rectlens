from fastapi import APIRouter

from rectlens import __version__
from rectlens.api.schemas import HealthOut

router = APIRouter(tags=["system"])


@router.get("/health", summary="Liveness probe")
def health() -> HealthOut:
    return HealthOut(status="ok", version=__version__)
