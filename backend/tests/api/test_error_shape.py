"""Framework-level errors use the same {detail, code} body as domain errors."""

from fastapi.testclient import TestClient
from sqlalchemy import inspect

from app.core.config import Settings
from app.main import create_app


def test_unknown_route_returns_consistent_404(client: TestClient) -> None:
    response = client.get("/api/does-not-exist")

    assert response.status_code == 404
    assert response.json() == {"detail": "Not Found", "code": "HTTP_404"}


def test_wrong_method_returns_consistent_405(client: TestClient) -> None:
    response = client.get("/api/auth/login")

    assert response.status_code == 405
    assert response.json()["code"] == "HTTP_405"


def test_tables_are_not_created_when_disabled(settings: Settings) -> None:
    app = create_app(settings.model_copy(update={"create_tables_on_startup": False}))

    with TestClient(app):
        table_names = inspect(app.state.engine).get_table_names()

    assert "users" not in table_names
