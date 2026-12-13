"""DELETE /api/events/{id} (admin only)"""

from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.factories import insert_event


def url(event_id: int) -> str:
    return f"/api/events/{event_id}"


def test_admin_deletes_event(client: TestClient, admin_headers, create_event) -> None:
    event = create_event()

    response = client.delete(url(event["id"]), headers=admin_headers)

    assert response.status_code == 204
    assert response.content == b""


def test_deleted_event_is_gone(client: TestClient, admin_headers, create_event, user_headers) -> None:
    event = create_event()
    client.delete(url(event["id"]), headers=admin_headers)

    assert client.get(url(event["id"]), headers=user_headers).status_code == 404
    assert client.get("/api/events", headers=user_headers).json() == []


def test_code_becomes_reusable_after_delete(client: TestClient, admin_headers, create_event) -> None:
    event = create_event(code="ROCK-1")
    client.delete(url(event["id"]), headers=admin_headers)

    create_event(code="ROCK-1")  # would fail with 409 if the old row remained


def test_past_event_can_be_deleted(client: TestClient, admin_headers, db_session: Session) -> None:
    past = insert_event(db_session)

    assert client.delete(url(past.id), headers=admin_headers).status_code == 204


def test_event_with_confirmed_bookings_cannot_be_deleted(
    client: TestClient, admin_headers, create_event, user_headers
) -> None:
    event = create_event()
    client.post(f"/api/events/{event['id']}/book", json={"tickets": 2}, headers=user_headers)

    response = client.delete(url(event["id"]), headers=admin_headers)

    assert response.status_code == 409
    assert response.json() == {
        "detail": "This event has confirmed bookings; they must be cancelled before it can be deleted",
        "code": "EVENT_HAS_BOOKINGS",
    }
    assert client.get(url(event["id"]), headers=user_headers).status_code == 200


def test_event_whose_bookings_were_all_cancelled_can_be_deleted(
    client: TestClient, admin_headers, create_event, user_headers
) -> None:
    event = create_event()
    booking = client.post(f"/api/events/{event['id']}/book", json={"tickets": 2}, headers=user_headers).json()
    client.post(f"/api/bookings/{booking['id']}/cancel", headers=user_headers)

    response = client.delete(url(event["id"]), headers=admin_headers)

    assert response.status_code == 204
    assert client.get("/api/bookings/me", headers=user_headers).json() == []


def test_unknown_event_returns_404(client: TestClient, admin_headers) -> None:
    response = client.delete(url(9999), headers=admin_headers)

    assert response.status_code == 404
    assert response.json()["code"] == "EVENT_NOT_FOUND"


def test_regular_user_is_forbidden(client: TestClient, create_event, user_headers) -> None:
    event = create_event()

    assert client.delete(url(event["id"]), headers=user_headers).status_code == 403


def test_anonymous_request_is_rejected(client: TestClient) -> None:
    assert client.delete(url(1)).status_code == 401
