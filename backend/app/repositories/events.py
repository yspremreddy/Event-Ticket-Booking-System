"""Persistence for events."""

from datetime import datetime
from decimal import Decimal

from sqlalchemy import ColumnElement, exists, or_, select, update
from sqlalchemy.orm import Session

from app.models.booking import Booking, BookingStatus
from app.models.event import Event
from app.schemas.events import EventSearchParams

_LIKE_ESCAPE = "\\"


def _contains(column: ColumnElement[str], text: str) -> ColumnElement[bool]:
    """Case-insensitive substring match that treats % and _ as literal characters."""
    escaped = text.replace(_LIKE_ESCAPE, _LIKE_ESCAPE * 2).replace("%", r"\%").replace("_", r"\_")
    return column.ilike(f"%{escaped}%", escape=_LIKE_ESCAPE)


class EventRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def get(self, event_id: int) -> Event | None:
        return self._session.get(Event, event_id)

    def get_by_code(self, code: str) -> Event | None:
        return self._session.scalars(select(Event).where(Event.code == code)).one_or_none()

    def list_starting_after(self, moment: datetime) -> list[Event]:
        """Events that start strictly after `moment`, soonest first."""
        return self.search(EventSearchParams(), starting_after=moment)

    def search(self, criteria: EventSearchParams, *, starting_after: datetime) -> list[Event]:
        """Events starting after `starting_after` that match every given criterion, soonest first."""
        conditions: list[ColumnElement[bool]] = [Event.starts_at > starting_after]
        if criteria.q:
            conditions.append(or_(_contains(Event.name, criteria.q), _contains(Event.venue, criteria.q)))
        if criteria.name:
            conditions.append(_contains(Event.name, criteria.name))
        if criteria.venue:
            conditions.append(_contains(Event.venue, criteria.venue))
        if criteria.category:
            conditions.append(Event.category == criteria.category)
        if criteria.date_from:
            conditions.append(Event.starts_at >= criteria.date_from)
        if criteria.date_to:
            conditions.append(Event.starts_at <= criteria.date_to)
        if criteria.min_price is not None:
            conditions.append(Event.price >= criteria.min_price)
        if criteria.max_price is not None:
            conditions.append(Event.price <= criteria.max_price)

        query = select(Event).where(*conditions).order_by(Event.starts_at, Event.id)
        return list(self._session.scalars(query))

    def add(self, event: Event) -> Event:
        """Persist a new event and commit."""
        self._session.add(event)
        self._session.commit()
        return event

    def save(self, event: Event) -> Event:
        """Commit changes made to an already persisted event."""
        self._session.commit()
        return event

    def increment_seats(self, event: Event, seats: int) -> Event:
        """Atomically add `seats` and commit (used by admins adding capacity)."""
        self.release_seats(event.id, seats)
        self._session.commit()
        self._session.refresh(event)
        return event

    def release_seats(self, event_id: int, seats: int) -> None:
        """Atomically add `seats` in the database (no read-modify-write race). Does not commit."""
        self._session.execute(
            update(Event)
            .where(Event.id == event_id)
            .values(seats_available=Event.seats_available + seats)
            .execution_options(synchronize_session=False)
        )

    def try_reserve_seats(self, event_id: int, tickets: int, *, now: datetime) -> Decimal | None:
        """Atomically take `tickets` seats if the event exists, has not started and has enough left.

        A single conditional UPDATE: the database re-checks the WHERE clause
        against the latest committed row, so concurrent bookings can never
        oversell (no read-then-write race). Returns the event's current price
        on success, or None if nothing was reserved. Does not commit: the
        caller commits together with the booking row.
        """
        statement = (
            update(Event)
            .where(Event.id == event_id, Event.starts_at > now, Event.seats_available >= tickets)
            .values(seats_available=Event.seats_available - tickets)
            .returning(Event.price)
            .execution_options(synchronize_session=False)
        )
        return self._session.execute(statement).scalar_one_or_none()

    def has_confirmed_bookings(self, event_id: int) -> bool:
        query = select(exists().where(Booking.event_id == event_id, Booking.status == BookingStatus.CONFIRMED))
        return bool(self._session.scalar(query))

    def delete(self, event: Event) -> None:
        """Delete an event; its (cancelled) bookings go with it via ON DELETE CASCADE."""
        self._session.delete(event)
        self._session.commit()

    def rollback(self) -> None:
        self._session.rollback()
