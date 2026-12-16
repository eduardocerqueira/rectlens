"""Serve the built web UI (single-page app) from the API process."""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, HTMLResponse, Response
from fastapi.staticfiles import StaticFiles

from rectlens.log import get_logger

log = get_logger("api.spa")
_RESERVED = ("api/", "docs", "redoc", "openapi.json")


def find_static_dir(configured: Path | None) -> Path | None:
    """The configured directory, else ``frontend/dist`` of a source checkout."""
    if configured is not None:
        return configured if (configured / "index.html").is_file() else None
    for parent in Path(__file__).resolve().parents:
        candidate = parent / "frontend" / "dist"
        if (candidate / "index.html").is_file():
            return candidate
    return None


_BEACON = (
    '<script defer src="https://static.cloudflareinsights.com/beacon.min.js"'
    ' data-cf-beacon=\'{{"token": "{token}"}}\'></script>'
)


def _index_html(root: Path, analytics_token: str | None) -> str:
    """``index.html``, with the Cloudflare Web Analytics beacon when a token is configured."""
    html = (root / "index.html").read_text(encoding="utf-8")
    if not analytics_token:
        return html
    return html.replace("</body>", _BEACON.format(token=analytics_token) + "</body>", 1)


def mount_spa(app: FastAPI, static_dir: Path, analytics_token: str | None = None) -> None:
    """Static assets plus an ``index.html`` fallback for client-side routes."""
    root = static_dir.resolve()
    index = _index_html(root, analytics_token)
    if (root / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=root / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> Response:
        if path.startswith(_RESERVED):
            raise HTTPException(status_code=404, detail="Not Found")
        file = (root / path).resolve()
        if path and path != "index.html" and file.is_file() and file.is_relative_to(root):
            return FileResponse(file)
        return HTMLResponse(index)

    log.info("serving web UI from %s (web analytics %s)", root, "on" if analytics_token else "off")
