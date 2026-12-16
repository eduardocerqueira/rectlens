"""Thin, typed HTTP client for the rectlens API (used by the CLI and agents)."""

from __future__ import annotations

from types import TracebackType
from typing import Any, Self

import httpx2

DEFAULT_API_URL = "http://127.0.0.1:8000"
Json = dict[str, Any]


class ApiError(Exception):
    """A non-2xx response, carrying the API's uniform error body."""

    def __init__(self, status: int, code: str, message: str, details: Any = None) -> None:
        super().__init__(f"{status} {code}: {message}")
        self.status, self.code, self.message, self.details = status, code, message, details


class RectLensClient:
    def __init__(
        self,
        base_url: str = DEFAULT_API_URL,
        *,
        client_name: str = "cli",
        timeout: float = 10.0,
        http: httpx2.Client | None = None,
    ) -> None:
        headers = {"X-RectLens-Client": client_name}
        self._http = http or httpx2.Client(base_url=base_url, timeout=timeout)
        self._http.headers.update(headers)

    def __enter__(self) -> Self:
        return self

    def __exit__(
        self,
        exc_type: type[BaseException] | None,
        exc: BaseException | None,
        tb: TracebackType | None,
    ) -> None:
        self._http.close()

    def _request(self, method: str, path: str, body: Json | None = None) -> Json:
        response = self._http.request(method, f"/api/v1{path}", json=body)
        if response.is_error:
            try:
                err = response.json()
                raise ApiError(
                    response.status_code, err["code"], err["message"], err.get("details")
                )
            except (ValueError, KeyError):
                raise ApiError(response.status_code, "http_error", response.text) from None
        result: Json = response.json()
        return result

    def health(self) -> Json:
        return self._request("GET", "/health")

    def info(self) -> Json:
        return self._request("GET", "/info")

    def analyze(self, a: Json, b: Json) -> Json:
        return self._request("POST", "/analyze", {"a": a, "b": b})

    def analyze_scene(self, rectangles: list[Json]) -> Json:
        return self._request("POST", "/analyze/scene", {"rectangles": rectangles})

    def generate(self, count: int, scenario: str = "random", seed: int | None = None) -> list[Json]:
        body: Json = {"count": count, "scenario": scenario, "seed": seed}
        rects: list[Json] = self._request("POST", "/rectangles/generate", body)["rectangles"]
        return rects

    def get_log_level(self) -> str:
        return str(self._request("GET", "/settings/log-level")["level"])

    def set_log_level(self, level: str) -> str:
        return str(self._request("PUT", "/settings/log-level", {"level": level})["level"])
