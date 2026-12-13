"""Shared pytest fixtures.

Every test gets its own app instance backed by a fresh SQLite *file* in
pytest's tmp_path, so tests are isolated, hit a real database engine,
and never touch the developer's PostgreSQL.
"""

from collections.abc import Callable, Iterator
from typing import Any

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from pwdlib import PasswordHash
from pwdlib.hashers.argon2 import Argon2Hasher
from sqlalchemy.orm import Session

from app.core import security
from app.core.config import Settings
from app.main import create_app
from app.models.user import User, UserRole
from tests.factories import event_payload


@pytest.fixture(autouse=True)
def fast_password_hashing(monkeypatch: pytest.MonkeyPatch) -> None:
    """Use minimal Argon2 cost in tests: same algorithm, a fraction of the CPU time.

    Production keeps pwdlib's recommended parameters (see app.core.security).
    """
    monkeypatch.setattr(
        security, "_password_hash", PasswordHash((Argon2Hasher(time_cost=1, memory_cost=1024, parallelism=1),))
    )


@pytest.fixture
def settings(tmp_path) -> Settings:
    return Settings(
        database_url=f"sqlite:///{tmp_path / 'test.db'}",
        jwt_secret="test-secret-key-that-is-at-least-32-bytes-long",
        access_token_expire_minutes=15,
    )


@pytest.fixture
def app(settings: Settings) -> FastAPI:
    return create_app(settings)


@pytest.fixture
def client(app: FastAPI) -> Iterator[TestClient]:
    # Entering the context runs the lifespan, which creates the tables.
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture
def db_session(app: FastAPI, client: TestClient) -> Iterator[Session]:
    """A session on the same database the app under test is using."""
    with app.state.session_factory() as session:
        yield session


DEFAULT_PASSWORD = "correct-horse-battery"


@pytest.fixture
def register_user(client: TestClient) -> Callable[..., dict[str, Any]]:
    """Factory: register a user through the API and return its JSON body."""

    def _register(
        email: str = "ada@example.com", password: str = DEFAULT_PASSWORD, full_name: str = "Ada Lovelace"
    ) -> dict[str, Any]:
        response = client.post(
            "/api/auth/register", json={"email": email, "password": password, "full_name": full_name}
        )
        assert response.status_code == 201, response.text
        return response.json()

    return _register


@pytest.fixture
def login(client: TestClient) -> Callable[..., dict[str, str]]:
    """Factory: log in through the API and return an Authorization header."""

    def _login(email: str = "ada@example.com", password: str = DEFAULT_PASSWORD) -> dict[str, str]:
        response = client.post("/api/auth/login", json={"email": email, "password": password})
        assert response.status_code == 200, response.text
        return {"Authorization": f"Bearer {response.json()['access_token']}"}

    return _login


@pytest.fixture
def user_headers(register_user, login) -> dict[str, str]:
    """Authorization header for a freshly registered regular user."""
    register_user(email="user@example.com", full_name="Regular User")
    return login(email="user@example.com")


@pytest.fixture
def admin_headers(register_user, login, db_session: Session) -> dict[str, str]:
    """Authorization header for an admin (registered, then promoted in the DB)."""
    admin = register_user(email="admin@example.com", full_name="Admin User")
    db_session.get(User, admin["id"]).role = UserRole.ADMIN
    db_session.commit()
    return login(email="admin@example.com")


@pytest.fixture
def create_event(client: TestClient, admin_headers: dict[str, str]) -> Callable[..., dict[str, Any]]:
    """Factory: create an event through the admin API and return its JSON body."""

    def _create(**overrides: Any) -> dict[str, Any]:
        response = client.post("/api/events", json=event_payload(**overrides), headers=admin_headers)
        assert response.status_code == 201, response.text
        return response.json()

    return _create
