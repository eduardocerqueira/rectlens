"""FastAPI application factory and ``rectlens-api`` entry point."""

import uvicorn
from fastapi import FastAPI

from rectlens import __version__
from rectlens.api.errors import register_error_handlers
from rectlens.api.middleware import register_middleware
from rectlens.api.routes import analysis, rectangles, system
from rectlens.api.spa import find_static_dir, mount_spa
from rectlens.config import Settings, get_settings
from rectlens.log import configure_logging

API_PREFIX = "/api/v1"


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level)
    app = FastAPI(
        openapi_tags=[
            {"name": "analysis", "description": "Intersection, containment and adjacency."},
            {"name": "rectangles", "description": "Rectangle generators."},
            {"name": "system", "description": "Health, metadata and runtime settings."},
        ],
        title="rectlens API",
        version=__version__,
        summary="Intersection, containment and adjacency analysis for axis-aligned rectangles.",
        docs_url="/docs",
        redoc_url="/redoc",
    )
    app.dependency_overrides[get_settings] = lambda: settings
    register_error_handlers(app)
    register_middleware(app)
    for module in (system, analysis, rectangles):
        app.include_router(module.router, prefix=API_PREFIX)
    if static_dir := find_static_dir(settings.static_dir):
        mount_spa(app, static_dir)
    return app


def main() -> None:
    settings = get_settings()
    uvicorn.run(
        create_app(settings),
        host=settings.host,
        port=settings.port,
        log_level=settings.log_level.lower(),
    )
