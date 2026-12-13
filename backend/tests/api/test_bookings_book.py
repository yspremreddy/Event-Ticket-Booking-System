"""POST /api/events/{id}/book"""

from datetime import datetime, timedelta
from decimal import Decimal

import pytest
from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.api.deps import get_now
from app.models.booking import Booking
from tests.factories import future, insert_event
from tests.helpers import seats_left


def book_url(event_id: int) -> str:
    return f"/api/events/{event_id}/book"


def booking_count(session: Session) -> int:
    return session.scalar(select(func.count()).select_from(Booking))


class TestSuccessfulBooking:
    def test_returns_the_confirmed_booking(self, client: TestClient, create_event, user_headers) -> None:
        event = create_event(price=49.99, seats_available=100)

        response = client.post(book_url(event["id"]), json={"tickets": 2}, headers=user_headers)

        assert response.status_code == 201
        body = response.json()
        assert isinstance(body["id"], int)
        assert body["tickets"] == 2
        assert body["unit_price"] == 49.99
        assert body["total_price"] == 99.98
        assert body["status"] == "confirmed"
        assert body["cancelled_at"] is None
        assert body["can_cancel"] is True
        assert body["event"] == {key: event[key] for key in ("id", "code", "name", "venue", "category", "starts_at")}

    def test_seats_available_decrease_by_the_tickets_booked(
        self, client: TestClient, create_event, user_headers
    ) -> None:
        event = create_event(seats_available=100)

        client.post(book_url(event["id"]), json={"tickets": 3}, headers=user_headers)

        assert seats_left(client, event["id"], user_headers) == 97

    def test_booked_at_is_the_current_time(self, app: FastAPI, client: TestClient, create_event, user_headers) -> None:
        event = create_event(starts_at=future(days=10).isoformat())
        now = future(days=1)
        app.dependency_overrides[get_now] = lambda: now

        body = client.post(book_url(event["id"]), json={"tickets": 1}, headers=user_headers).json()

        assert datetime.fromisoformat(body["booked_at"]) == now

    def test_booking_is_stored_with_user_event_and_price_snapshot(
        self, client: TestClient, create_event, user_headers, admin_headers, db_session: Session
    ) -> None:
        event = create_event(price=20, seats_available=10)
        me = client.get("/api/auth/me", headers=user_headers).json()
        booking_id = client.post(book_url(event["id"]), json={"tickets": 4}, headers=user_headers).json()["id"]

        # A later price change must not rewrite what the customer paid.
        client.put(f"/api/events/{event['id']}", json={"price": 99}, headers=admin_headers)

        booking = db_session.get(Booking, booking_id)
        assert booking.user_id == me["id"]
        assert booking.event_id == event["id"]
        assert booking.tickets == 4
        assert booking.unit_price == Decimal("20.00")
        assert booking.total_price == Decimal("80.00")
        assert booking.status == "confirmed"
        assert booking.booked_at is not None

    def test_booking_the_last_seats_sells_the_event_out(self, client: TestClient, create_event, user_headers) -> None:
        event = create_event(seats_available=3)

        response = client.post(book_url(event["id"]), json={"tickets": 3}, headers=user_headers)

        assert response.status_code == 201
        assert seats_left(client, event["id"], user_headers) == 0

    def test_admins_can_book_too(self, client: TestClient, create_event, admin_headers) -> None:
        event = create_event()

        assert client.post(book_url(event["id"]), json={"tickets": 1}, headers=admin_headers).status_code == 201


class TestTicketCountValidation:
    @pytest.mark.parametrize("tickets", [0, -1, 1.5, "2", True, None])
    def test_invalid_ticket_count_is_rejected_and_seats_unchanged(
        self, client: TestClient, create_event, user_headers, db_session: Session, tickets
    ) -> None:
        event = create_event(seats_available=10)

        response = client.post(book_url(event["id"]), json={"tickets": tickets}, headers=user_headers)

        assert response.status_code == 422
        assert response.json()["code"] == "VALIDATION_ERROR"
        assert seats_left(client, event["id"], user_headers) == 10
        assert booking_count(db_session) == 0

    def test_missing_ticket_count_is_rejected(self, client: TestClient, create_event, user_headers) -> None:
        event = create_event()

        assert client.post(book_url(event["id"]), json={}, headers=user_headers).status_code == 422

    def test_more_tickets_than_available_is_rejected_and_seats_unchanged(
        self, client: TestClient, create_event, user_headers, db_session: Session
    ) -> None:
        event = create_event(seats_available=3)

        response = client.post(book_url(event["id"]), json={"tickets": 4}, headers=user_headers)

        assert response.status_code == 400
        assert response.json() == {"detail": "Only 3 seats left for this event", "code": "NOT_ENOUGH_SEATS"}
        assert seats_left(client, event["id"], user_headers) == 3
        assert booking_count(db_session) == 0

    def test_sold_out_event_cannot_be_booked(self, client: TestClient, create_event, user_headers) -> None:
        event = create_event(seats_available=0)

        response = client.post(book_url(event["id"]), json={"tickets": 1}, headers=user_headers)

        assert response.status_code == 400
        assert response.json()["code"] == "EVENT_SOLD_OUT"


class TestNoPastEvents:
    def test_event_that_already_happened_cannot_be_booked(
        self, client: TestClient, user_headers, db_session: Session
    ) -> None:
        past = insert_event(db_session, seats_available=10)

        response = client.post(book_url(past.id), json={"tickets": 1}, headers=user_headers)

        assert response.status_code == 400
        assert response.json()["code"] == "EVENT_ALREADY_STARTED"
        assert booking_count(db_session) == 0

    def test_event_cannot_be_booked_at_its_start_time(
        self, app: FastAPI, client: TestClient, create_event, user_headers
    ) -> None:
        starts_at = future(days=2)
        event = create_event(starts_at=starts_at.isoformat(), seats_available=10)
        app.dependency_overrides[get_now] = lambda: starts_at

        response = client.post(book_url(event["id"]), json={"tickets": 1}, headers=user_headers)

        assert response.status_code == 400
        assert response.json()["code"] == "EVENT_ALREADY_STARTED"
        assert seats_left(client, event["id"], user_headers) == 10

    def test_event_can_be_booked_a_second_before_it_starts(
        self, app: FastAPI, client: TestClient, create_event, user_headers
    ) -> None:
        starts_at = future(days=2)
        event = create_event(starts_at=starts_at.isoformat())
        app.dependency_overrides[get_now] = lambda: starts_at - timedelta(seconds=1)

        assert client.post(book_url(event["id"]), json={"tickets": 1}, headers=user_headers).status_code == 201


class TestBookingAccess:
    def test_unknown_event_returns_404(self, client: TestClient, user_headers) -> None:
        response = client.post(book_url(9999), json={"tickets": 1}, headers=user_headers)

        assert response.status_code == 404
        assert response.json()["code"] == "EVENT_NOT_FOUND"

    def test_anonymous_request_is_rejected(self, client: TestClient) -> None:
        assert client.post(book_url(1), json={"tickets": 1}).status_code == 401
