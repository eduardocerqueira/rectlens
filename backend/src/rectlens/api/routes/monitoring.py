"""Monitoring endpoints: summary for charts, paged tables, CSV export. These calls are not
recorded themselves, so a dashboard that polls does not drown its own data."""

import time
from datetime import datetime
from typing import Annotated, Literal

from fastapi import APIRouter, HTTPException, Query, Response
from pydantic import BaseModel, Field

from rectlens.services.monitoring import MonitoringStore, get_store

router = APIRouter(prefix="/monitoring", tags=["monitoring"])

Window = Literal["5m", "15m", "1h", "24h", "7d", "all"]
_SECONDS = {"5m": 300, "15m": 900, "1h": 3600, "24h": 86_400, "7d": 604_800}
Table = Literal["requests", "analyses", "agents", "logs"]

WindowQuery = Annotated[Window, Query(description="Time window, newest data last")]
Limit = Annotated[int, Query(ge=1, le=1000)]
Offset = Annotated[int, Query(ge=0)]


def _store() -> MonitoringStore:
    if (store := get_store()) is None:
        raise HTTPException(503, "monitoring is disabled (RECTLENS_MONITORING_ENABLED=false)")
    return store


def _since(window: Window, store: MonitoringStore) -> float:
    if window == "all":
        return store.oldest() or time.time() - _SECONDS["24h"]
    return time.time() - _SECONDS[window]


# ------------------------------------------------------------------------------- models


class RequestRow(BaseModel):
    id: int
    ts: datetime
    client: str
    method: str
    path: str
    status: int
    duration_ms: float
    request_id: str | None


class AnalysisRow(BaseModel):
    id: int
    ts: datetime
    client: str
    kind: str
    rectangles: int
    pairs: int
    intersection: int | None
    containment: int | None
    adjacency: int | None
    identical: int | None
    separate: int | None
    duration_ms: float


class AgentRow(BaseModel):
    id: int
    ts: datetime
    client: str | None
    protocol: str
    operation: str
    vendor: str | None
    model: str | None
    input_tokens: int | None
    output_tokens: int | None
    duration_ms: float | None
    ok: bool
    error: str | None
    agreement: float | None


class LogRow(BaseModel):
    id: int
    ts: datetime
    level: str
    logger: str
    message: str


class Page[T](BaseModel):
    items: list[T]
    total: int = Field(description="Rows matching the filters, for pagination")


class RequestStats(BaseModel):
    total: int
    errors: int
    p50_ms: float | None
    p95_ms: float | None
    by_client: dict[str, int]


class AnalysisStats(BaseModel):
    total: int
    pairs: int
    relations: dict[str, int]


class AgentStats(BaseModel):
    total: int
    failed: int
    by_protocol: dict[str, int]
    input_tokens: int
    output_tokens: int
    mean_agreement: float | None


class Bucket(BaseModel):
    start: datetime
    by_client: dict[str, int]


class Summary(BaseModel):
    window_seconds: float
    requests: RequestStats
    analyses: AnalysisStats
    agents: AgentStats
    logs: dict[str, int] = Field(description="Log records per level")
    timeline: list[Bucket] = Field(description="API calls per time bucket and client")


# ------------------------------------------------------------------------------- routes


def _filters(**values: str | int | None) -> dict[str, str]:
    return {k: str(v) for k, v in values.items() if v is not None}


@router.get("/summary", summary="KPIs and time series for the dashboard")
def summary(window: WindowQuery = "24h") -> Summary:
    store = _store()
    return Summary.model_validate(store.summary(since=_since(window, store)))


@router.get("/requests", summary="API calls, newest first")
def requests(
    window: WindowQuery = "24h",
    client: str | None = None,
    method: str | None = None,
    status: int | None = None,
    limit: Limit = 100,
    offset: Offset = 0,
) -> Page[RequestRow]:
    store = _store()
    rows, total = store.rows(
        "requests",
        since=_since(window, store),
        filters=_filters(client=client, method=method, status=status),
        limit=limit,
        offset=offset,
    )
    return Page[RequestRow](items=[RequestRow.model_validate(r) for r in rows], total=total)


@router.get("/analyses", summary="Engine analyses, newest first")
def analyses(
    window: WindowQuery = "24h",
    client: str | None = None,
    kind: str | None = None,
    limit: Limit = 100,
    offset: Offset = 0,
) -> Page[AnalysisRow]:
    store = _store()
    rows, total = store.rows(
        "analyses",
        since=_since(window, store),
        filters=_filters(client=client, kind=kind),
        limit=limit,
        offset=offset,
    )
    return Page[AnalysisRow](items=[AnalysisRow.model_validate(r) for r in rows], total=total)


@router.get("/agents", summary="MCP tool calls, A2A messages and LLM calls, newest first")
def agents(
    window: WindowQuery = "24h",
    protocol: Literal["mcp", "a2a", "llm"] | None = None,
    operation: str | None = None,
    limit: Limit = 100,
    offset: Offset = 0,
) -> Page[AgentRow]:
    store = _store()
    rows, total = store.rows(
        "agents",
        since=_since(window, store),
        filters=_filters(protocol=protocol, operation=operation),
        limit=limit,
        offset=offset,
    )
    return Page[AgentRow](items=[AgentRow.model_validate(r) for r in rows], total=total)


@router.get("/logs", summary="Application log records, newest first")
def logs(
    window: WindowQuery = "24h",
    level: Literal["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"] | None = None,
    limit: Limit = 100,
    offset: Offset = 0,
) -> Page[LogRow]:
    store = _store()
    rows, total = store.rows(
        "logs",
        since=_since(window, store),
        filters=_filters(level=level),
        limit=limit,
        offset=offset,
    )
    return Page[LogRow](items=[LogRow.model_validate(r) for r in rows], total=total)


class ExportFilters(BaseModel):
    """The same filters as the table's list endpoint; one that does not apply is a 422."""

    window: Window = "all"
    client: str | None = None
    method: str | None = None
    status: int | None = None
    kind: str | None = None
    protocol: str | None = None
    operation: str | None = None
    level: str | None = None


@router.get(
    "/export/{table}.csv",
    summary="Download a table as CSV",
    response_class=Response,
    responses={200: {"content": {"text/csv": {}}}},
)
def export(table: Table, query: Annotated[ExportFilters, Query()]) -> Response:
    store = _store()
    since = None if query.window == "all" else _since(query.window, store)
    filters = _filters(**query.model_dump(exclude={"window"}))
    try:
        body = store.export_csv(table, since=since, filters=filters)
    except ValueError as exc:
        raise HTTPException(422, str(exc)) from exc
    return Response(
        body,
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="rectlens-{table}.csv"'},
    )


@router.delete("/data", summary="Delete all monitoring data", status_code=204)
def clear() -> None:
    _store().clear()
