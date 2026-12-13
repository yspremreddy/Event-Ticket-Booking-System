"""POST /api/auth/register"""

from fastapi.testclient import TestClient
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.user import User

REGISTER_URL = "/api/auth/register"


def valid_payload(**overrides: object) -> dict[str, object]:
    payload: dict[str, object] = {
        "email": "ada@example.com",
        "password": "correct-horse-battery",
        "full_name": "Ada Lovelace",
    }
    payload.update(overrides)
    return payload


class TestRegisterSuccess:
    def test_returns_201_with_public_user_fields(self, client: TestClient) -> None:
        response = client.post(REGISTER_URL, json=valid_payload())

        assert response.status_code == 201
        body = response.json()
        assert body["email"] == "ada@example.com"
        assert body["full_name"] == "Ada Lovelace"
        assert body["role"] == "user"
        assert isinstance(body["id"], int)

    def test_never_exposes_password_or_hash(self, client: TestClient) -> None:
        body = client.post(REGISTER_URL, json=valid_payload()).json()

        assert "password" not in body
        assert "password_hash" not in body

    def test_stores_a_hash_not_the_plain_password(self, client: TestClient, db_session: Session) -> None:
        client.post(REGISTER_URL, json=valid_payload())

        user = db_session.scalars(select(User)).one()
        assert user.password_hash != "correct-horse-battery"
        assert user.password_hash.startswith("$argon2")

    def test_normalises_email_to_lowercase(self, client: TestClient) -> None:
        body = client.post(REGISTER_URL, json=valid_payload(email="Ada@Example.COM")).json()

        assert body["email"] == "ada@example.com"

    def test_cannot_self_assign_admin_role(self, client: TestClient) -> None:
        body = client.post(REGISTER_URL, json=valid_payload(role="admin")).json()

        assert body["role"] == "user"


class TestRegisterConflicts:
    def test_duplicate_email_is_rejected_with_409(self, client: TestClient) -> None:
        client.post(REGISTER_URL, json=valid_payload())

        response = client.post(REGISTER_URL, json=valid_payload())

        assert response.status_code == 409
        assert response.json()["code"] == "EMAIL_ALREADY_REGISTERED"
        assert "already registered" in response.json()["detail"]

    def test_duplicate_check_ignores_email_case(self, client: TestClient) -> None:
        client.post(REGISTER_URL, json=valid_payload(email="ada@example.com"))

        response = client.post(REGISTER_URL, json=valid_payload(email="ADA@example.com"))

        assert response.status_code == 409


class TestRegisterValidation:
    def test_invalid_email_is_rejected(self, client: TestClient) -> None:
        response = client.post(REGISTER_URL, json=valid_payload(email="not-an-email"))

        assert response.status_code == 422
        assert response.json()["code"] == "VALIDATION_ERROR"

    def test_password_shorter_than_8_chars_is_rejected(self, client: TestClient) -> None:
        response = client.post(REGISTER_URL, json=valid_payload(password="short"))

        assert response.status_code == 422

    def test_blank_full_name_is_rejected(self, client: TestClient) -> None:
        response = client.post(REGISTER_URL, json=valid_payload(full_name="   "))

        assert response.status_code == 422

    def test_missing_fields_are_reported(self, client: TestClient) -> None:
        response = client.post(REGISTER_URL, json={})

        assert response.status_code == 422
        body = response.json()
        assert body["detail"] == "Request validation failed"
        missing = {tuple(err["loc"]) for err in body["errors"]}
        assert {("body", "email"), ("body", "password"), ("body", "full_name")} <= missing
