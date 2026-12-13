"""require_admin dependency, tested through a probe route mounted for the test."""

import pytest
from fastapi import Depends, FastAPI
from fastapi.testclient import TestClient

from app.api.deps import require_admin

PROBE_URL = "/api/_test/admin-only"


@pytest.fixture
def app(app: FastAPI) -> FastAPI:
    @app.get(PROBE_URL, dependencies=[Depends(require_admin)])
    def admin_only() -> dict[str, bool]:
        return {"ok": True}

    return app


def test_admin_is_allowed(client: TestClient, admin_headers) -> None:
    response = client.get(PROBE_URL, headers=admin_headers)

    assert response.status_code == 200


def test_regular_user_is_forbidden(client: TestClient, user_headers) -> None:
    response = client.get(PROBE_URL, headers=user_headers)

    assert response.status_code == 403
    assert response.json() == {"detail": "Admin privileges required", "code": "ADMIN_ONLY"}


def test_anonymous_request_is_unauthenticated(client: TestClient) -> None:
    response = client.get(PROBE_URL)

    assert response.status_code == 401
