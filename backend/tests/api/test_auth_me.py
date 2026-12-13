"""GET /api/auth/me: exercises the get_current_user dependency."""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import Settings
from app.core.security import create_access_token
from app.models.user import User, UserRole

ME_URL = "/api/auth/me"


def bearer(token: str) -> dict[str, str]:
    return {"Authorization": f"Bearer {token}"}


def test_valid_token_returns_the_current_user(client: TestClient, register_user, login) -> None:
    user = register_user()

    response = client.get(ME_URL, headers=login())

    assert response.status_code == 200
    assert response.json() == user


def test_role_is_read_from_the_database_not_the_token(
    client: TestClient, register_user, login, db_session: Session
) -> None:
    user = register_user()
    headers = login()  # token issued while still a regular user
    db_session.get(User, user["id"]).role = UserRole.ADMIN
    db_session.commit()

    response = client.get(ME_URL, headers=headers)

    assert response.json()["role"] == "admin"


def test_missing_token_is_rejected(client: TestClient) -> None:
    response = client.get(ME_URL)

    assert response.status_code == 401
    assert response.json()["code"] == "NOT_AUTHENTICATED"
    assert response.headers["WWW-Authenticate"] == "Bearer"


@pytest.mark.parametrize("header", ["Token abc", "Bearer", "Bearer   ", "abc"])
def test_malformed_authorization_header_is_rejected(client: TestClient, header: str) -> None:
    response = client.get(ME_URL, headers={"Authorization": header})

    assert response.status_code == 401


def test_tampered_token_is_rejected(client: TestClient, register_user, login) -> None:
    register_user()
    token = login()["Authorization"].removeprefix("Bearer ")

    response = client.get(ME_URL, headers=bearer(token[:-2] + "xx"))

    assert response.status_code == 401
    assert response.json()["code"] == "INVALID_TOKEN"


def test_expired_token_is_rejected(client: TestClient, register_user, settings: Settings) -> None:
    user = register_user()
    token = create_access_token(subject=str(user["id"]), secret=settings.jwt_secret, expires_in=timedelta(seconds=-1))

    response = client.get(ME_URL, headers=bearer(token))

    assert response.status_code == 401
    assert response.json()["code"] == "INVALID_TOKEN"


@pytest.mark.parametrize("subject", ["9999", "not-a-number"])
def test_token_for_unknown_user_is_rejected(client: TestClient, settings: Settings, subject: str) -> None:
    token = create_access_token(subject=subject, secret=settings.jwt_secret, expires_in=timedelta(minutes=5))

    response = client.get(ME_URL, headers=bearer(token))

    assert response.status_code == 401
    assert response.json()["code"] == "INVALID_TOKEN"
