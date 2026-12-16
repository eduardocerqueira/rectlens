"""FastAPI application factory and ``rectlens-api`` entry point."""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI

from rectlens import __version__
from rectlens.agents.a2a_server import mount_a2a
from rectlens.agents.mcp_server import build_mcp_server
from rectlens.api.errors import register_error_handlers
from rectlens.api.middleware import register_middleware
from rectlens.api.routes import advanced, analysis, rectangles, system
from rectlens.api.routes import monitoring as monitoring_routes
from rectlens.api.spa import find_static_dir, mount_spa
from rectlens.config import Settings, get_settings
from rectlens.log import configure_logging
from rectlens.services import monitoring

API_PREFIX = "/api/v1"


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or get_settings()
    configure_logging(settings.log_level)
    monitoring.configure(settings.data_dir, enabled=settings.monitoring_enabled)
    mcp = build_mcp_server(settings)
    mcp_app = mcp.streamable_http_app(
        streamable_http_path="/mcp", stateless_http=True, json_response=True, host=settings.host
    )

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        async with mcp.session_manager.run():
            yield

    app = FastAPI(
        lifespan=lifespan,
        openapi_tags=[
            {"name": "analysis", "description": "Intersection, containment and adjacency."},
            {"name": "rectangles", "description": "Rectangle generators."},
            {"name": "advanced", "description": "LLM mode: vision check and chat."},
            {"name": "monitoring", "description": "API calls, analyses, agents and logs."},
            {"name": "system", "description": "Health, metadata and runtime settings."},
            {"name": "A2A: Agent Card", "description": "Agent-to-agent discovery."},
            {"name": "A2A: JSON-RPC", "description": "Agent-to-agent messages."},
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
    for module in (system, analysis, rectangles, advanced, monitoring_routes):
        app.include_router(module.router, prefix=API_PREFIX)
    # Agent interfaces: same service layer as REST. MCP routes go in before the SPA fallback.
    app.router.routes.extend(mcp_app.routes)
    mount_a2a(app, settings)
    if static_dir := find_static_dir(settings.static_dir):
        mount_spa(app, static_dir, settings.web_analytics_token)
    return app


def main() -> None:
    settings = get_settings()
    uvicorn.run(
        create_app(settings),
        host=settings.host,
        port=settings.port,
        log_level=settings.log_level.lower(),
    )
