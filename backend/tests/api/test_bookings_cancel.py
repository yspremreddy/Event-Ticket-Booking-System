"""POST /api/bookings/{id}/cancel"""

from datetime import datetime, timedelta

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.deps import get_now
from tests.factories import future
from tests.helpers import book, seats_left


def cancel_url(booking_id: int) -> str:
    return f"/api/bookings/{booking_id}/cancel"


class TestSuccessfulCancellation:
    def test_owner_cancels_and_tickets_return_to_the_event(
        self, client: TestClient, create_event, user_headers
    ) -> None:
        event = create_event(seats_available=10)
        booking = book(client, event["id"], user_headers, tickets=4)

        response = client.post(cancel_url(booking["id"]), headers=user_headers)

        assert response.status_code == 200
        body = response.json()
        assert body["status"] == "cancelled"
        assert body["can_cancel"] is False
        assert body["cancelled_at"] is not None
        assert seats_left(client, event["id"], user_headers) == 10

    def test_cancelled_at_is_the_current_time(
        self, app: FastAPI, client: TestClient, create_event, user_headers
    ) -> None:
        event = create_event(starts_at=future(days=10).isoformat())
        booking = book(client, event["id"], user_headers)
        now = future(days=3)
        app.dependency_overrides[get_now] = lambda: now

        body = client.post(cancel_url(booking["id"]), headers=user_headers).json()

        assert datetime.fromisoformat(body["cancelled_at"]) == now

    def test_cancellation_is_visible_in_my_bookings(self, client: TestClient, create_event, user_headers) -> None:
        booking = book(client, create_event()["id"], user_headers)
        client.post(cancel_url(booking["id"]), headers=user_headers)

        [listed] = client.get("/api/bookings/me", headers=user_headers).json()

        assert (listed["id"], listed["status"]) == (booking["id"], "cancelled")

    def test_freed_seats_can_be_booked_again(
        self, client: TestClient, create_event, user_headers, admin_headers
    ) -> None:
        event = create_event(seats_available=2)
        booking = book(client, event["id"], user_headers, tickets=2)
        client.post(cancel_url(booking["id"]), headers=user_headers)

        response = client.post(f"/api/events/{event['id']}/book", json={"tickets": 2}, headers=admin_headers)

        assert response.status_code == 201


class TestOnlyTheOwnerCanCancel:
    def test_another_user_cannot_cancel(
        self, client: TestClient, create_event, user_headers, register_user, login
    ) -> None:
        event = create_event(seats_available=10)
        booking = book(client, event["id"], user_headers, tickets=3)
        register_user(email="mallory@example.com", full_name="Mallory")

        response = client.post(cancel_url(booking["id"]), headers=login(email="mallory@example.com"))

        assert response.status_code == 403
        assert response.json() == {"detail": "You can only cancel your own bookings", "code": "NOT_BOOKING_OWNER"}
        assert seats_left(client, event["id"], user_headers) == 7

    def test_an_admin_cannot_cancel_someone_elses_booking(
        self, client: TestClient, create_event, user_headers, admin_headers
    ) -> None:
        booking = book(client, create_event()["id"], user_headers)

        assert client.post(cancel_url(booking["id"]), headers=admin_headers).status_code == 403


class TestCancellationRules:
    def test_booking_cannot_be_cancelled_twice(self, client: TestClient, create_event, user_headers) -> None:
        event = create_event(seats_available=10)
        booking = book(client, event["id"], user_headers, tickets=4)
        client.post(cancel_url(booking["id"]), headers=user_headers)

        response = client.post(cancel_url(booking["id"]), headers=user_headers)

        assert response.status_code == 400
        assert response.json()["code"] == "BOOKING_ALREADY_CANCELLED"
        assert seats_left(client, event["id"], user_headers) == 10  # not 14

    def test_cannot_cancel_once_the_event_has_started(
        self, app: FastAPI, client: TestClient, create_event, user_headers
    ) -> None:
        starts_at = future(days=2)
        event = create_event(starts_at=starts_at.isoformat(), seats_available=10)
        booking = book(client, event["id"], user_headers, tickets=2)
        app.dependency_overrides[get_now] = lambda: starts_at

        response = client.post(cancel_url(booking["id"]), headers=user_headers)

        assert response.status_code == 400
        assert response.json()["code"] == "EVENT_ALREADY_STARTED"
        assert seats_left(client, event["id"], user_headers) == 8

    def test_can_cancel_a_second_before_the_event_starts(
        self, app: FastAPI, client: TestClient, create_event, user_headers
    ) -> None:
        starts_at = future(days=2)
        booking = book(client, create_event(starts_at=starts_at.isoformat())["id"], user_headers)
        app.dependency_overrides[get_now] = lambda: starts_at - timedelta(seconds=1)

        assert client.post(cancel_url(booking["id"]), headers=user_headers).status_code == 200


class TestCancellationAccess:
    def test_unknown_booking_returns_404(self, client: TestClient, user_headers) -> None:
        response = client.post(cancel_url(9999), headers=user_headers)

        assert response.status_code == 404
        assert response.json()["code"] == "BOOKING_NOT_FOUND"

    def test_anonymous_request_is_rejected(self, client: TestClient) -> None:
        response = client.post(cancel_url(1))

        assert response.status_code == 401
        assert response.json()["code"] == "NOT_AUTHENTICATED"
