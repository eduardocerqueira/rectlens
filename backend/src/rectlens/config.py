"""Runtime settings, read from ``RECTLENS_*`` environment variables."""

from functools import lru_cache
from typing import Literal

from pydantic_settings import BaseSettings, SettingsConfigDict

LogLevel = Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="RECTLENS_", env_file=".env", extra="ignore")

    host: str = "127.0.0.1"
    port: int = 8000
    log_level: LogLevel = "ERROR"
    max_scene_rectangles: int = 500


@lru_cache
def get_settings() -> Settings:
    return Settings()
