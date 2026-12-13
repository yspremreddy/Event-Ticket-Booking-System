"""`python -m app.cli seed-demo`: loads demo events so the UI has something to show."""

from datetime import UTC, datetime

import pytest
from fastapi.testclient import TestClient

from app.cli import main
from app.core.config import Settings
from app.main import create_app


@pytest.fixture
def env_settings(settings: Settings, monkeypatch: pytest.MonkeyPatch) -> Settings:
    monkeypatch.setenv("DATABASE_URL", settings.database_url)
    monkeypatch.setenv("JWT_SECRET", settings.jwt_secret)
    return settings


def upcoming_events(settings: Settings) -> list[dict]:
    with TestClient(create_app(settings)) as client:
        client.post("/api/auth/register", json={"email": "u@example.com", "password": "pass-1234", "full_name": "U"})
        token = client.post("/api/auth/login", json={"email": "u@example.com", "password": "pass-1234"}).json()
        response = client.get("/api/events", headers={"Authorization": f"Bearer {token['access_token']}"})
    assert response.status_code == 200
    return response.json()


def test_seeds_upcoming_events_across_every_category(env_settings: Settings, capsys) -> None:
    assert main(["seed-demo"]) == 0

    events = upcoming_events(env_settings)
    assert len(events) >= 8
    assert {e["category"] for e in events} == {"concert", "conference", "sports", "theatre"}
    assert all(datetime.fromisoformat(e["starts_at"]) > datetime.now(UTC) for e in events)
    assert any(e["seats_available"] == 0 for e in events), "a sold-out event shows the disabled Book button"
    assert f"Seeded {len(events)} events" in capsys.readouterr().out


def test_running_twice_does_not_duplicate_events(env_settings: Settings, capsys) -> None:
    main(["seed-demo"])
    first = len(upcoming_events(env_settings))
    capsys.readouterr()

    assert main(["seed-demo"]) == 0

    assert len(upcoming_events(env_settings)) == first
    assert "Seeded 0 events" in capsys.readouterr().out
