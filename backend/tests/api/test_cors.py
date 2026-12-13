"""CORS: a frontend hosted on another origin may call the API (only if configured)."""

import pytest
from fastapi.testclient import TestClient

from app.core.config import Settings
from app.main import create_app

FRONTEND = "https://tickets.example.com"


@pytest.fixture
def cors_client(settings: Settings):
    app = create_app(settings.model_copy(update={"cors_origins": [FRONTEND]}))
    with TestClient(app) as client:
        yield client


def preflight(client: TestClient, origin: str):
    return client.options(
        "/api/events",
        headers={
            "Origin": origin,
            "Access-Control-Request-Method": "GET",
            "Access-Control-Request-Headers": "authorization",
        },
    )


def test_configured_origin_passes_preflight(cors_client: TestClient) -> None:
    response = preflight(cors_client, FRONTEND)

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == FRONTEND
    assert "authorization" in response.headers["access-control-allow-headers"].lower()


def test_unknown_origin_is_not_allowed(cors_client: TestClient) -> None:
    response = preflight(cors_client, "https://evil.example.com")

    assert "access-control-allow-origin" not in response.headers


def test_no_cross_origin_access_by_default(client: TestClient) -> None:
    response = preflight(client, FRONTEND)

    assert "access-control-allow-origin" not in response.headers


def test_origins_can_be_set_as_a_comma_separated_env_var(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv("CORS_ORIGINS", "https://a.example.com, https://b.example.com")

    assert Settings().cors_origins == ["https://a.example.com", "https://b.example.com"]
