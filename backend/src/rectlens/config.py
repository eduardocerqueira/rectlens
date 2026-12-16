"""Runtime settings, read from ``RECTLENS_*`` environment variables."""

from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends
from pydantic_settings import BaseSettings, SettingsConfigDict

LogLevel = Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="RECTLENS_", env_file=".env", extra="ignore")

    host: str = "127.0.0.1"
    port: int = 8000
    log_level: LogLevel = "ERROR"
    max_scene_rectangles: int = 500
    public_url: str = "http://127.0.0.1:8000"
    """Externally reachable base URL, advertised in the A2A agent card."""
    static_dir: Path | None = None
    """Built web UI to serve at ``/``; defaults to ``frontend/dist`` in a checkout."""


@lru_cache
def get_settings() -> Settings:
    return Settings()


SettingsDep = Annotated[Settings, Depends(get_settings)]
"""FastAPI dependency; ``create_app`` overrides it with the app's own settings."""
