import pytest
from fastapi.testclient import TestClient

from rectlens.api.app import create_app
from rectlens.config import Settings


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app(Settings(max_scene_rectangles=10)), raise_server_exceptions=False)
