"""Request logging. Clients identify themselves with the ``X-RectLens-Client`` header
(ui, cli…); MCP and A2A traffic is recognised by path; anything else is ``http``."""

import time
import uuid
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response

from rectlens.log import get_logger
from rectlens.services import monitoring

CLIENT_HEADER = "X-RectLens-Client"
REQUEST_ID_HEADER = "X-Request-ID"
log = get_logger("api.requests")

_RECORDED = ("/api/", "/mcp", "/a2a", "/.well-known/")
# Pollers: the dashboard itself, and health checks (scripts, Docker every few seconds).
_NOT_RECORDED = ("/api/v1/monitoring", "/api/v1/health")


def client_of(request: Request) -> str:
    path = request.url.path
    if path.startswith("/mcp"):
        return "mcp"
    if path.startswith(("/a2a", "/.well-known/agent-card")):
        return "a2a"
    return request.headers.get(CLIENT_HEADER, "http")[:32] or "http"


def register_middleware(app: FastAPI) -> None:
    @app.middleware("http")
    async def log_requests(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        request_id = request.headers.get(REQUEST_ID_HEADER) or uuid.uuid4().hex
        client = client_of(request)
        start = time.perf_counter()
        with monitoring.client_scope(client):
            response = await call_next(request)
        elapsed_ms = (time.perf_counter() - start) * 1000
        path = request.url.path
        if path.startswith(_RECORDED) and not path.startswith(_NOT_RECORDED):
            monitoring.record(
                "requests",
                client=client,
                method=request.method,
                path=path,
                status=response.status_code,
                duration_ms=round(elapsed_ms, 3),
                request_id=request_id,
            )
        response.headers[REQUEST_ID_HEADER] = request_id
        log.info(
            "%s %s -> %d (%.1f ms) client=%s id=%s",
            request.method,
            request.url.path,
            response.status_code,
            elapsed_ms,
            client,
            request_id,
        )
        return response
