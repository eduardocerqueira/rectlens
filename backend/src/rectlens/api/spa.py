"""Serve the built web UI (single-page app) from the API process."""

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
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


def mount_spa(app: FastAPI, static_dir: Path) -> None:
    """Static assets plus an ``index.html`` fallback for client-side routes."""
    root = static_dir.resolve()
    if (root / "assets").is_dir():
        app.mount("/assets", StaticFiles(directory=root / "assets"), name="assets")

    @app.get("/{path:path}", include_in_schema=False)
    def spa(path: str) -> FileResponse:
        if path.startswith(_RESERVED):
            raise HTTPException(status_code=404, detail="Not Found")
        file = (root / path).resolve()
        if path and file.is_file() and file.is_relative_to(root):
            return FileResponse(file)
        return FileResponse(root / "index.html")

    log.info("serving web UI from %s", root)
