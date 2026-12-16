from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from rectlens.api.app import create_app
from rectlens.api.spa import find_static_dir
from rectlens.config import Settings


@pytest.fixture
def spa_client(tmp_path: Path) -> TestClient:
    (tmp_path / "assets").mkdir()
    (tmp_path / "index.html").write_text("<html><body>rectlens ui</body></html>")
    (tmp_path / "favicon.svg").write_text("<svg/>")
    (tmp_path / "assets" / "app.js").write_text("console.log(1)")
    return TestClient(create_app(Settings(static_dir=tmp_path)))


def test_serves_index_and_client_routes(spa_client: TestClient) -> None:
    assert "rectlens ui" in spa_client.get("/").text
    assert "rectlens ui" in spa_client.get("/help").text


def test_serves_static_files(spa_client: TestClient) -> None:
    assert spa_client.get("/assets/app.js").text == "console.log(1)"
    assert spa_client.get("/favicon.svg").text == "<svg/>"


def test_api_routes_are_not_swallowed(spa_client: TestClient) -> None:
    assert spa_client.get("/api/v1/health").json()["status"] == "ok"
    assert spa_client.get("/api/v1/nope").status_code == 404
    assert spa_client.get("/docs").status_code == 200


def test_path_traversal_falls_back_to_index(spa_client: TestClient) -> None:
    assert "rectlens ui" in spa_client.get("/..%2F..%2Fetc%2Fpasswd").text


def test_missing_static_dir_is_ignored(tmp_path: Path) -> None:
    assert find_static_dir(tmp_path) is None


def test_no_analytics_script_by_default(spa_client: TestClient) -> None:
    assert "cloudflareinsights" not in spa_client.get("/").text


def test_analytics_beacon_with_a_token(tmp_path: Path) -> None:
    (tmp_path / "index.html").write_text("<html><body>rectlens ui</body></html>")
    client = TestClient(create_app(Settings(static_dir=tmp_path, web_analytics_token="abc123")))
    for path in ("/", "/help", "/index.html"):
        html = client.get(path).text
        assert 'data-cf-beacon=\'{"token": "abc123"}\'></script></body>' in html


def test_analytics_token_must_be_alphanumeric() -> None:
    with pytest.raises(ValueError, match=r"should match pattern"):
        Settings(web_analytics_token='x"><script>alert(1)</script>')
