"""Test data builders."""

from datetime import UTC, datetime, timedelta
from decimal import Decimal
from typing import Any

from sqlalchemy.orm import Session

from app.models.event import Event, EventCategory


def future(days: int = 30, hours: int = 0) -> datetime:
    """An aware UTC instant comfortably in the future, truncated to whole seconds."""
    return (datetime.now(UTC) + timedelta(days=days, hours=hours)).replace(microsecond=0)


def insert_event(session: Session, **overrides: Any) -> Event:
    """Insert an event straight into the DB, bypassing API rules (e.g. to create past events)."""
    fields: dict[str, Any] = {
        "code": "PAST-001",
        "name": "Yesterday's Gig",
        "venue": "Old Hall",
        "category": EventCategory.CONCERT,
        "starts_at": datetime.now(UTC) - timedelta(days=1),
        "price": Decimal("10.00"),
        "seats_available": 10,
    }
    fields.update(overrides)
    event = Event(**fields)
    session.add(event)
    session.commit()
    return event


def event_payload(**overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "code": "ROCK-2027",
        "name": "Rock Night",
        "venue": "City Arena",
        "category": "concert",
        "starts_at": future().isoformat(),
        "price": 49.99,
        "seats_available": 100,
    }
    payload.update(overrides)
    return payload
