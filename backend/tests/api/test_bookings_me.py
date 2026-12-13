"""GET /api/bookings/me"""

from datetime import UTC, datetime, timedelta
from decimal import Decimal

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.api.deps import get_now
from app.models.booking import Booking, BookingStatus
from tests.factories import future, insert_event
from tests.helpers import book

MY_BOOKINGS_URL = "/api/bookings/me"


def test_lists_only_my_bookings(client: TestClient, create_event, user_headers, admin_headers) -> None:
    event = create_event()
    mine = book(client, event["id"], user_headers, tickets=2)
    book(client, event["id"], admin_headers)  # someone else's

    response = client.get(MY_BOOKINGS_URL, headers=user_headers)

    assert response.status_code == 200
    assert response.json() == [mine]


def test_newest_booking_first(app: FastAPI, client: TestClient, create_event, user_headers) -> None:
    rock = create_event(code="ROCK-1", starts_at=future(days=20).isoformat())
    jazz = create_event(code="JAZZ-1", starts_at=future(days=20).isoformat())
    app.dependency_overrides[get_now] = lambda: future(days=1)
    book(client, rock["id"], user_headers)
    app.dependency_overrides[get_now] = lambda: future(days=2)
    book(client, jazz["id"], user_headers)

    codes = [b["event"]["code"] for b in client.get(MY_BOOKINGS_URL, headers=user_headers).json()]

    assert codes == ["JAZZ-1", "ROCK-1"]


def test_past_and_cancelled_bookings_are_listed_but_not_cancellable(
    client: TestClient, user_headers, db_session: Session
) -> None:
    me = client.get("/api/auth/me", headers=user_headers).json()
    past_event = insert_event(db_session, code="PAST-1")
    future_event = insert_event(db_session, code="FUT-1", starts_at=datetime.now(UTC) + timedelta(days=5))
    common = {"user_id": me["id"], "tickets": 1, "unit_price": Decimal("10"), "total_price": Decimal("10")}
    db_session.add_all(
        [
            Booking(event_id=past_event.id, booked_at=datetime.now(UTC) - timedelta(days=3), **common),
            Booking(
                event_id=future_event.id,
                booked_at=datetime.now(UTC) - timedelta(days=2),
                status=BookingStatus.CANCELLED,
                cancelled_at=datetime.now(UTC) - timedelta(days=1),
                **common,
            ),
        ]
    )
    db_session.commit()

    body = client.get(MY_BOOKINGS_URL, headers=user_headers).json()

    assert [(b["event"]["code"], b["status"], b["can_cancel"]) for b in body] == [
        ("FUT-1", "cancelled", False),
        ("PAST-1", "confirmed", False),
    ]
    assert body[0]["cancelled_at"] is not None


def test_empty_when_nothing_booked(client: TestClient, user_headers) -> None:
    response = client.get(MY_BOOKINGS_URL, headers=user_headers)

    assert response.status_code == 200
    assert response.json() == []


def test_requires_authentication(client: TestClient) -> None:
    assert client.get(MY_BOOKINGS_URL).status_code == 401
