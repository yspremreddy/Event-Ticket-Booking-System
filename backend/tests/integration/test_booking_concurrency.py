"""Many simultaneous bookings must never oversell an event.

Runs against a SQLite file always, and against PostgreSQL when
TEST_POSTGRES_URL is set, e.g.:

    docker compose up -d db
    TEST_POSTGRES_URL=postgresql+psycopg://tickets:tickets@localhost:5432/tickets uv run pytest tests/integration
"""

import os
import threading
from collections.abc import Iterator
from datetime import UTC, datetime, timedelta
from decimal import Decimal

import pytest
from sqlalchemy import Engine, func, select
from sqlalchemy.orm import Session, sessionmaker

import app.models  # noqa: F401  (registers tables)
from app.core.errors import BusinessRuleError
from app.db.base import Base
from app.db.session import create_db_engine, create_session_factory
from app.models.booking import Booking
from app.models.event import Event, EventCategory
from app.models.user import User
from app.repositories.bookings import BookingRepository
from app.repositories.events import EventRepository
from app.services.bookings import BookingService

pytestmark = pytest.mark.integration


@pytest.fixture(params=["sqlite", "postgresql"])
def engine(request: pytest.FixtureRequest, tmp_path) -> Iterator[Engine]:
    if request.param == "sqlite":
        url = f"sqlite:///{tmp_path / 'concurrency.db'}"
    else:
        url = os.environ.get("TEST_POSTGRES_URL") or pytest.skip("set TEST_POSTGRES_URL to run against PostgreSQL")
    engine = create_db_engine(url)
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    yield engine
    Base.metadata.drop_all(engine)
    engine.dispose()


@pytest.fixture
def session_factory(engine: Engine) -> sessionmaker[Session]:
    return create_session_factory(engine)


def seed(session_factory: sessionmaker[Session], *, seats: int) -> tuple[User, int]:
    with session_factory() as session:
        user = User(email="crowd@example.com", full_name="Crowd", password_hash="x")
        event = Event(
            code="HOT-1",
            name="Hot Ticket",
            venue="Tiny Club",
            category=EventCategory.CONCERT,
            starts_at=datetime.now(UTC) + timedelta(days=7),
            price=Decimal("25.00"),
            seats_available=seats,
        )
        session.add_all([user, event])
        session.commit()
        return user, event.id


def book_concurrently(
    session_factory: sessionmaker[Session], user: User, event_id: int, *, attempts: int, tickets: int
) -> tuple[int, int]:
    """Fire `attempts` bookings at once; return (succeeded, rejected)."""
    barrier = threading.Barrier(attempts)
    outcomes: list[str] = []
    lock = threading.Lock()

    def attempt() -> None:
        with session_factory() as session:
            service = BookingService(EventRepository(session), BookingRepository(session), now=datetime.now(UTC))
            barrier.wait()
            try:
                service.book(user, event_id, tickets)
                result = "ok"
            except BusinessRuleError:
                result = "rejected"
        with lock:
            outcomes.append(result)

    threads = [threading.Thread(target=attempt) for _ in range(attempts)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()
    return outcomes.count("ok"), outcomes.count("rejected")


def final_state(session_factory: sessionmaker[Session], event_id: int) -> tuple[int, int]:
    with session_factory() as session:
        seats = session.get(Event, event_id).seats_available
        sold = session.scalar(select(func.coalesce(func.sum(Booking.tickets), 0)).where(Booking.event_id == event_id))
        return seats, sold


def test_twenty_buyers_for_five_seats(session_factory: sessionmaker[Session]) -> None:
    user, event_id = seed(session_factory, seats=5)

    succeeded, rejected = book_concurrently(session_factory, user, event_id, attempts=20, tickets=1)

    assert (succeeded, rejected) == (5, 15)
    assert final_state(session_factory, event_id) == (0, 5)


def test_simultaneous_cancellations_return_seats_once(session_factory: sessionmaker[Session]) -> None:
    user, event_id = seed(session_factory, seats=10)
    with session_factory() as session:
        service = BookingService(EventRepository(session), BookingRepository(session), now=datetime.now(UTC))
        booking_id = service.book(user, event_id, 4).id
    barrier = threading.Barrier(8)
    outcomes: list[str] = []
    lock = threading.Lock()

    def attempt() -> None:
        with session_factory() as session:
            service = BookingService(EventRepository(session), BookingRepository(session), now=datetime.now(UTC))
            barrier.wait()
            try:
                service.cancel(user, booking_id)
                result = "ok"
            except BusinessRuleError:
                result = "rejected"
        with lock:
            outcomes.append(result)

    threads = [threading.Thread(target=attempt) for _ in range(8)]
    for thread in threads:
        thread.start()
    for thread in threads:
        thread.join()

    assert (outcomes.count("ok"), outcomes.count("rejected")) == (1, 7)
    with session_factory() as session:
        assert session.get(Event, event_id).seats_available == 10


def test_multi_ticket_bookings_never_exceed_capacity(session_factory: sessionmaker[Session]) -> None:
    user, event_id = seed(session_factory, seats=5)

    succeeded, rejected = book_concurrently(session_factory, user, event_id, attempts=10, tickets=2)

    assert (succeeded, rejected) == (2, 8)
    assert final_state(session_factory, event_id) == (1, 4)
