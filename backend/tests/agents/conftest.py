from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient

from rectlens.api.app import create_app
from rectlens.config import Settings


@pytest.fixture
def agent_client() -> Iterator[TestClient]:
    """Runs the app lifespan (MCP session manager). MCP's DNS-rebinding protection
    only accepts localhost hosts with a port, like a real client sends."""
    app = create_app(Settings(max_scene_rectangles=10, llm_api_key=None))
    with TestClient(app, base_url="http://localhost:8000") as client:
        yield client
