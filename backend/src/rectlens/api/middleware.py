"""Request logging. Clients identify themselves with the ``X-RectLens-Client`` header
(ui, cli…); MCP and A2A traffic is recognised by path; anything else is ``http``."""

import time
import uuid
from collections.abc import Awaitable, Callable

from fastapi import FastAPI, Request, Response

from rectlens.log import get_logger

CLIENT_HEADER = "X-RectLens-Client"
REQUEST_ID_HEADER = "X-Request-ID"
log = get_logger("api.requests")


def client_of(request: Request) -> str:
    path = request.url.path
    if path.startswith("/mcp"):
        return "mcp"
    if path.startswith(("/a2a", "/.well-known/agent-card")):
        return "a2a"
    return request.headers.get(CLIENT_HEADER, "http")


def register_middleware(app: FastAPI) -> None:
    @app.middleware("http")
    async def log_requests(
        request: Request, call_next: Callable[[Request], Awaitable[Response]]
    ) -> Response:
        request_id = request.headers.get(REQUEST_ID_HEADER) or uuid.uuid4().hex
        client = client_of(request)
        start = time.perf_counter()
        response = await call_next(request)
        elapsed_ms = (time.perf_counter() - start) * 1000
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
