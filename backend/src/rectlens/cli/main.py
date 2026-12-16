"""``rectlens`` command line. Every command (except ``serve``) calls the API."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Annotated, Any

import httpx2
import typer
from rich.console import Console
from rich.table import Table

from rectlens import __version__
from rectlens.client import DEFAULT_API_URL, ApiError, Json, RectLensClient
from rectlens.core import Scenario

app = typer.Typer(
    name="rectlens",
    help="Intersection, containment and adjacency analysis for rectangles (via the rectlens API).",
    no_args_is_help=True,
    rich_markup_mode="rich",
)
console = Console()
err_console = Console(stderr=True)


class State:
    api_url: str = DEFAULT_API_URL
    as_json: bool = False


state = State()


def make_client() -> RectLensClient:
    """Factory so tests can point the CLI at an in-process app."""
    return RectLensClient(state.api_url)


def _call(fn: Any, *args: Any) -> Any:
    try:
        with make_client() as client:
            return fn(client, *args)
    except ApiError as exc:
        err_console.print(f"[red]API error[/red] {exc.status} {exc.code}: {exc.message}")
        if exc.details:
            err_console.print_json(data=exc.details)
        raise typer.Exit(1) from None
    except httpx2.TransportError as exc:  # connection refused, DNS, timeout…
        err_console.print(f"[red]Cannot reach the API at {state.api_url}[/red]: {exc}")
        err_console.print("Start it with [bold]rectlens serve[/bold] or set --api-url.")
        raise typer.Exit(2) from None


def _emit(data: Any) -> bool:
    """Print raw JSON when --json is set; return whether it did."""
    if state.as_json:
        typer.echo(json.dumps(data, indent=2))
    return state.as_json


def parse_rect(value: str, default_id: str | None = None) -> Json:
    """Parse ``x,y,width,height`` or ``id=x,y,width,height``."""
    rid, _, coords = value.rpartition("=")
    try:
        x, y, w, h = (float(v) for v in coords.split(","))
    except ValueError:
        raise typer.BadParameter(f"expected [id=]x,y,width,height, got {value!r}") from None
    return {"id": rid or default_id, "x": x, "y": y, "width": w, "height": h}


def _fmt(n: float) -> str:
    return f"{n:g}"


def _point(p: Json) -> str:
    return f"({_fmt(p['x'])}, {_fmt(p['y'])})"


def _labels(pair: Json) -> str:
    kind = pair["adjacency"]["kind"]
    return ", ".join(f"adjacency ({kind})" if r == "adjacency" else r for r in pair["relations"])


def _pair_details(pair: Json) -> str:
    parts = []
    if pair["intersection"]["intersects"]:
        parts.append("points " + " ".join(_point(p) for p in pair["intersection"]["points"]))
    if pair["containment"]["contains"]:
        outer = pair[pair["containment"]["container"]]["id"]
        parts.append(f"{outer} is the container")
    for shared in pair["adjacency"]["shared"]:
        seg = shared["segment"]
        parts.append(
            f"{shared['side_a']}|{shared['side_b']} {_point(seg['start'])}-{_point(seg['end'])}"
        )
    return "; ".join(parts)


def _print_pairs(pairs: list[Json]) -> None:
    table = Table(title="Pairs", show_lines=False)
    for col in ("A", "B", "Relations", "Details"):
        table.add_column(col)
    for pair in pairs:
        table.add_row(pair["a"]["id"], pair["b"]["id"], _labels(pair), _pair_details(pair))
    console.print(table)


@app.callback()
def main(
    api_url: Annotated[
        str, typer.Option(envvar="RECTLENS_API_URL", help="Base URL of the rectlens API.")
    ] = DEFAULT_API_URL,
    as_json: Annotated[bool, typer.Option("--json", help="Print raw JSON responses.")] = False,
) -> None:
    state.api_url, state.as_json = api_url.rstrip("/"), as_json


@app.command()
def analyze(
    a: Annotated[str, typer.Argument(help="Rectangle A as [id=]x,y,width,height")],
    b: Annotated[str, typer.Argument(help="Rectangle B as [id=]x,y,width,height")],
) -> None:
    """Classify a pair: intersection (with points), containment, adjacency."""
    result = _call(RectLensClient.analyze, parse_rect(a, "A"), parse_rect(b, "B"))
    if not _emit(result):
        _print_pairs([result])


def _load_rectangles(source: str) -> list[Json]:
    text = sys.stdin.read() if source == "-" else Path(source).read_text()
    data = json.loads(text)
    rects: list[Json] = data["rectangles"] if isinstance(data, dict) else data
    return rects


def _print_scene(result: Json) -> None:
    _print_pairs(result["pairs"])
    table = Table(title="Rectangles")
    for col in ("Id", "Contains", "Contained by", "Intersects", "Adjacent to"):
        table.add_column(col)
    for s in result["summaries"]:
        table.add_row(
            s["id"],
            *(
                ", ".join(s[k]) or "-"
                for k in ("contains", "contained_by", "intersects", "adjacent_to")
            ),
        )
    console.print(table)
    totals = ", ".join(f"{k}: {v}" for k, v in result["totals"].items() if v)
    console.print(f"[bold]{len(result['pairs'])} pairs[/bold] — {totals}")


@app.command()
def scene(
    source: Annotated[
        str,
        typer.Argument(
            help="JSON file with a list of rectangles (or {rectangles: [...]}); - for stdin"
        ),
    ],
) -> None:
    """Classify every pair among the rectangles of a scene."""
    try:
        rects = _load_rectangles(source)
    except (OSError, ValueError, KeyError) as exc:
        raise typer.BadParameter(f"cannot read rectangles from {source!r}: {exc}") from None
    result = _call(RectLensClient.analyze_scene, rects)
    if not _emit(result):
        _print_scene(result)


@app.command()
def generate(
    count: Annotated[int, typer.Option("--count", "-n", min=1, max=100)] = 5,
    scenario: Annotated[Scenario, typer.Option("--scenario", "-s")] = Scenario.MIXED,
    seed: Annotated[int | None, typer.Option(help="Reproducible output")] = None,
    analyze_too: Annotated[
        bool, typer.Option("--analyze", help="Also classify the generated scene")
    ] = False,
) -> None:
    """Generate rectangles for a scenario (prints JSON usable by `rectlens scene -`)."""
    rects = _call(RectLensClient.generate, count, scenario.value, seed)
    if not analyze_too:
        typer.echo(json.dumps(rects, indent=2))
        return
    result = _call(RectLensClient.analyze_scene, rects)
    if not _emit(result):
        _print_scene(result)


@app.command()
def info() -> None:
    """Show API version, modes and limits."""
    data = _call(RectLensClient.info)
    if not _emit(data):
        for key, value in data.items():
            console.print(f"[bold]{key}[/bold]: {value}")


@app.command("log-level")
def log_level(
    level: Annotated[
        str | None, typer.Argument(help="DEBUG, INFO, WARNING, ERROR or CRITICAL; omit to read")
    ] = None,
) -> None:
    """Read or change the API log level at runtime."""
    if level is None:
        typer.echo(_call(RectLensClient.get_log_level))
    else:
        typer.echo(_call(RectLensClient.set_log_level, level.upper()))


@app.command()
def serve() -> None:
    """Run the API server (configure with RECTLENS_HOST/PORT/LOG_LEVEL)."""
    from rectlens.api.app import main as run_api  # noqa: PLC0415 - server deps only when serving

    run_api()


@app.command()
def version() -> None:
    """Print the CLI version."""
    typer.echo(__version__)
