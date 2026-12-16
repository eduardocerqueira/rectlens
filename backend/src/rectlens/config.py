"""Runtime settings, read from ``RECTLENS_*`` environment variables."""

from enum import StrEnum
from functools import lru_cache
from pathlib import Path
from typing import Annotated, Literal

from fastapi import Depends
from pydantic import SecretStr, StringConstraints
from pydantic_settings import BaseSettings, SettingsConfigDict

LogLevel = Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"]


class Vendor(StrEnum):
    """LLM vendors supported by advanced mode."""

    ANTHROPIC = "anthropic"
    OPENAI = "openai"
    GOOGLE = "google"
    OPENAI_COMPATIBLE = "openai-compatible"
    """Any OpenAI-compatible endpoint (Ollama, vLLM, LM Studio...): needs ``base_url``."""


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
    data_dir: Path | None = None
    """Where the monitoring database lives; unset keeps monitoring in memory."""
    monitoring_enabled: bool = True
    web_analytics_token: Annotated[str, StringConstraints(pattern=r"^[A-Za-z0-9]+$")] | None = None
    """Cloudflare Web Analytics site token. When set, the UI page loads Cloudflare's beacon,
    which counts page views by country, browser and path. Unset: no third-party script."""

    # Advanced mode. Browser users send their own key per request; these optional server-side
    # values are the fallback (and what A2A text requests use). Never logged or returned.
    llm_vendor: Vendor = Vendor.ANTHROPIC
    llm_model: str | None = None
    llm_api_key: SecretStr | None = None
    llm_base_url: str | None = None
    llm_allow_custom_base_url: bool = True
    """Accept a per-request base URL (needed for OpenAI-compatible endpoints). Turn it off on
    shared deployments: the server makes requests to whatever URL a client sends."""
    max_vision_rectangles: int = 20


@lru_cache
def get_settings() -> Settings:
    return Settings()


SettingsDep = Annotated[Settings, Depends(get_settings)]
"""FastAPI dependency; ``create_app`` overrides it with the app's own settings."""
