"""FastAPI application factory and ``rectlens-api`` entry point."""

import uvicorn
from fastapi import FastAPI

from rectlens import __version__
from rectlens.api.routes import analysis, health
from rectlens.config import Settings, get_settings
from rectlens.log import configure_logging

API_PREFIX = "/api/v1"


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level)
    app = FastAPI(
        title="rectlens API",
        version=__version__,
        summary="Intersection, containment and adjacency analysis for axis-aligned rectangles.",
        docs_url="/docs",
        redoc_url="/redoc",
    )
    for module in (health, analysis):
        app.include_router(module.router, prefix=API_PREFIX)
    return app


def main() -> None:
    settings = get_settings()
    uvicorn.run(
        create_app(settings),
        host=settings.host,
        port=settings.port,
        log_level=settings.log_level.lower(),
    )
