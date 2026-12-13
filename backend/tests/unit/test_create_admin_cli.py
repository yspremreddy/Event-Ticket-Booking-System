"""`python -m app.cli create-admin`: the only way to obtain an admin account."""

import pytest
from fastapi.testclient import TestClient

from app.cli import main
from app.core.config import Settings
from app.main import create_app

ADMIN_ARGS = ["create-admin", "--email", "Boss@Example.com", "--password", "admin-pass-123", "--name", "The Boss"]


@pytest.fixture
def env_settings(settings: Settings, monkeypatch: pytest.MonkeyPatch) -> Settings:
    """Point the CLI (which reads env vars) at the per-test SQLite database."""
    monkeypatch.setenv("DATABASE_URL", settings.database_url)
    monkeypatch.setenv("JWT_SECRET", settings.jwt_secret)
    return settings


def login(client: TestClient, email: str, password: str):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def test_creates_an_admin_who_can_log_in(env_settings: Settings, capsys) -> None:
    exit_code = main(ADMIN_ARGS)

    assert exit_code == 0
    assert "Created admin boss@example.com" in capsys.readouterr().out
    with TestClient(create_app(env_settings)) as client:
        response = login(client, "boss@example.com", "admin-pass-123")
    assert response.status_code == 200
    assert response.json()["user"]["role"] == "admin"


def test_promotes_an_existing_user_without_changing_password(env_settings: Settings, capsys) -> None:
    with TestClient(create_app(env_settings)) as client:
        client.post(
            "/api/auth/register",
            json={"email": "boss@example.com", "password": "original-pass", "full_name": "The Boss"},
        )

    exit_code = main(ADMIN_ARGS)

    assert exit_code == 0
    assert "Promoted boss@example.com to admin" in capsys.readouterr().out
    with TestClient(create_app(env_settings)) as client:
        response = login(client, "boss@example.com", "original-pass")
    assert response.json()["user"]["role"] == "admin"


def test_invalid_input_exits_with_error(env_settings: Settings, capsys) -> None:
    exit_code = main(["create-admin", "--email", "not-an-email", "--password", "short", "--name", "X"])

    assert exit_code == 1
    assert "Invalid admin details" in capsys.readouterr().err
