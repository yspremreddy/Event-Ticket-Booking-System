"""POST /api/events/{id}/add-seats (admin only)"""

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.api.deps import get_now
from tests.factories import future, insert_event


def url(event_id: int) -> str:
    return f"/api/events/{event_id}/add-seats"


def test_admin_adds_seats(client: TestClient, admin_headers, create_event) -> None:
    event = create_event(seats_available=100)

    response = client.post(url(event["id"]), json={"seats": 50}, headers=admin_headers)

    assert response.status_code == 200
    assert response.json() == {**event, "seats_available": 150}


def test_added_seats_are_persisted(client: TestClient, admin_headers, create_event, user_headers) -> None:
    event = create_event(seats_available=0)
    client.post(url(event["id"]), json={"seats": 20}, headers=admin_headers)
    client.post(url(event["id"]), json={"seats": 5}, headers=admin_headers)

    assert client.get(f"/api/events/{event['id']}", headers=user_headers).json()["seats_available"] == 25


@pytest.mark.parametrize("seats", [0, -5, 1.5, "10", True, None])
def test_seats_must_be_a_positive_whole_number(
    client: TestClient, admin_headers, create_event, user_headers, seats
) -> None:
    event = create_event(seats_available=100)

    response = client.post(url(event["id"]), json={"seats": seats}, headers=admin_headers)

    assert response.status_code == 422
    assert client.get(f"/api/events/{event['id']}", headers=user_headers).json()["seats_available"] == 100


def test_missing_seats_is_rejected(client: TestClient, admin_headers, create_event) -> None:
    event = create_event()

    assert client.post(url(event["id"]), json={}, headers=admin_headers).status_code == 422


def test_event_that_has_started_cannot_get_seats(client: TestClient, admin_headers, db_session: Session) -> None:
    past = insert_event(db_session)

    response = client.post(url(past.id), json={"seats": 10}, headers=admin_headers)

    assert response.status_code == 400
    assert response.json()["code"] == "EVENT_ALREADY_STARTED"


def test_start_boundary_uses_the_clock(app: FastAPI, client: TestClient, admin_headers, create_event) -> None:
    starts_at = future(days=2)
    event = create_event(starts_at=starts_at.isoformat())
    app.dependency_overrides[get_now] = lambda: starts_at

    response = client.post(url(event["id"]), json={"seats": 10}, headers=admin_headers)

    assert response.status_code == 400


def test_unknown_event_returns_404(client: TestClient, admin_headers) -> None:
    response = client.post(url(9999), json={"seats": 10}, headers=admin_headers)

    assert response.status_code == 404
    assert response.json()["code"] == "EVENT_NOT_FOUND"


def test_regular_user_is_forbidden(client: TestClient, create_event, user_headers) -> None:
    event = create_event()

    assert client.post(url(event["id"]), json={"seats": 10}, headers=user_headers).status_code == 403


def test_anonymous_request_is_rejected(client: TestClient) -> None:
    assert client.post(url(1), json={"seats": 10}).status_code == 401
