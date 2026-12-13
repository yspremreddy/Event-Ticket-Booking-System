"""POST /api/auth/login"""

from fastapi.testclient import TestClient

from app.core.config import Settings
from app.core.security import decode_access_token
from tests.conftest import DEFAULT_PASSWORD

LOGIN_URL = "/api/auth/login"


class TestLoginSuccess:
    def test_returns_bearer_token_and_user(self, client: TestClient, register_user) -> None:
        user = register_user()

        response = client.post(LOGIN_URL, json={"email": "ada@example.com", "password": DEFAULT_PASSWORD})

        assert response.status_code == 200
        body = response.json()
        assert body["token_type"] == "bearer"
        assert body["access_token"]
        assert body["expires_in"] == 15 * 60
        assert body["user"] == user

    def test_token_identifies_the_user(self, client: TestClient, register_user, settings: Settings) -> None:
        user = register_user()

        token = client.post(LOGIN_URL, json={"email": "ada@example.com", "password": DEFAULT_PASSWORD}).json()[
            "access_token"
        ]

        assert decode_access_token(token, secret=settings.jwt_secret) == str(user["id"])

    def test_email_is_case_insensitive(self, client: TestClient, register_user) -> None:
        register_user(email="ada@example.com")

        response = client.post(LOGIN_URL, json={"email": "ADA@Example.com", "password": DEFAULT_PASSWORD})

        assert response.status_code == 200


class TestLoginFailure:
    def test_wrong_password_is_rejected(self, client: TestClient, register_user) -> None:
        register_user()

        response = client.post(LOGIN_URL, json={"email": "ada@example.com", "password": "wrong-password"})

        assert response.status_code == 401
        assert response.json()["code"] == "INVALID_CREDENTIALS"

    def test_unknown_email_gets_the_same_error_as_wrong_password(self, client: TestClient, register_user) -> None:
        register_user()
        wrong_password = client.post(LOGIN_URL, json={"email": "ada@example.com", "password": "wrong-password"})

        unknown_email = client.post(LOGIN_URL, json={"email": "nobody@example.com", "password": DEFAULT_PASSWORD})

        assert unknown_email.status_code == 401
        assert unknown_email.json() == wrong_password.json()

    def test_missing_credentials_fail_validation(self, client: TestClient) -> None:
        response = client.post(LOGIN_URL, json={"email": "ada@example.com"})

        assert response.status_code == 422
