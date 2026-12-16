import json
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from rich.console import Console
from typer.testing import CliRunner

from rectlens import __version__
from rectlens.api.app import create_app
from rectlens.cli import main as cli
from rectlens.client import RectLensClient
from rectlens.config import Settings

runner = CliRunner()


@pytest.fixture(autouse=True)
def in_process_api(monkeypatch: pytest.MonkeyPatch) -> None:
    """Point the CLI at an in-process app instead of a live server."""
    app = create_app(Settings())
    monkeypatch.setattr(cli, "make_client", lambda: RectLensClient(http=TestClient(app)))
    monkeypatch.setattr(cli, "console", Console(width=200))


def run(*args: str, stdin: str | None = None) -> str:
    result = runner.invoke(cli.app, list(args), input=stdin)
    assert result.exit_code == 0, result.output
    return result.output


def test_analyze_table() -> None:
    out = run("analyze", "0,0,14,10", "12,4,7,2")
    assert "intersection" in out
    assert "(14, 4) (14, 6)" in out


def test_analyze_json_with_ids() -> None:
    data = json.loads(run("--json", "analyze", "big=0,0,14,10", "small=0,3,4,4"))
    assert data["relations"] == ["containment", "adjacency"]
    assert data["a"]["id"] == "big"


def test_analyze_rejects_bad_rectangle() -> None:
    result = runner.invoke(cli.app, ["analyze", "0,0,14", "1,1,1,1"])
    assert result.exit_code == 2
    assert "x,y,width,height" in result.output


def test_api_validation_error_exits_1() -> None:
    result = runner.invoke(cli.app, ["analyze", "0,0,0,10", "1,1,1,1"])
    assert result.exit_code == 1


def test_scene_from_file(tmp_path: Path) -> None:
    scene = tmp_path / "scene.json"
    scene.write_text(
        json.dumps(
            {
                "rectangles": [
                    {"id": "R1", "x": 0, "y": 0, "width": 20, "height": 20},
                    {"id": "R2", "x": 0, "y": 5, "width": 5, "height": 5},
                    {"id": "R3", "x": 100, "y": 0, "width": 5, "height": 5},
                ]
            }
        )
    )
    out = run("scene", str(scene))
    assert "adjacency (sub-line)" in out
    assert "3 pairs" in out


def test_scene_from_stdin_json() -> None:
    rects = [
        {"x": 0, "y": 0, "width": 10, "height": 10},
        {"x": 10, "y": 0, "width": 5, "height": 5},
    ]
    data = json.loads(run("--json", "scene", "-", stdin=json.dumps(rects)))
    assert data["pairs"][0]["adjacency"]["kind"] == "sub-line"


def test_scene_missing_file() -> None:
    assert runner.invoke(cli.app, ["scene", "/nope.json"]).exit_code == 2


def test_generate_then_analyze() -> None:
    rects = json.loads(run("generate", "-n", "3", "-s", "adjacency", "--seed", "1"))
    assert len(rects) == 3
    assert "pairs" in run("generate", "-n", "4", "--analyze", "--seed", "2")


def test_info_and_log_level() -> None:
    assert __version__ in run("info")
    assert run("log-level", "info").strip() == "INFO"
    assert run("log-level").strip() == "INFO"


def test_version() -> None:
    assert run("version").strip() == __version__


def test_unreachable_api(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(cli, "make_client", lambda: RectLensClient("http://127.0.0.1:9"))
    result = runner.invoke(cli.app, ["info"])
    assert result.exit_code == 2
    assert "Cannot reach the API" in result.output
