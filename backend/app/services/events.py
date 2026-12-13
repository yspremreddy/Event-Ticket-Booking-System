"""Event management use cases and their business rules."""

from collections.abc import Callable
from datetime import datetime

from sqlalchemy.exc import IntegrityError

from app.core.errors import BusinessRuleError, ConflictError, NotFoundError
from app.models.event import Event
from app.repositories.events import EventRepository
from app.schemas.events import EventCreate, EventSearchParams, EventUpdate


def _code_taken(code: str) -> ConflictError:
    return ConflictError(f"An event with code '{code}' already exists", code="EVENT_CODE_EXISTS")


class EventService:
    def __init__(self, events: EventRepository, *, now: datetime) -> None:
        self._events = events
        self._now = now

    def create(self, data: EventCreate) -> Event:
        """Create an event. Rules: start time in the future, unique code."""
        self._ensure_starts_in_future(data.starts_at)
        self._ensure_code_is_free(data.code)
        event = Event(**data.model_dump())
        return self._commit_unique(lambda: self._events.add(event), code=data.code)

    def update(self, event_id: int, data: EventUpdate) -> Event:
        """Apply a partial update, re-checking the same rules as create."""
        event = self.get(event_id)
        # EventUpdate rejects explicit nulls, so "not None" means "was sent".
        if data.starts_at is not None:
            self._ensure_starts_in_future(data.starts_at)
        if data.code is not None and data.code != event.code:
            self._ensure_code_is_free(data.code)

        for field, value in data.changes().items():
            setattr(event, field, value)
        return self._commit_unique(lambda: self._events.save(event), code=event.code)

    def add_seats(self, event_id: int, seats: int) -> Event:
        """Increase capacity of an event that has not started yet."""
        event = self.get(event_id)
        if event.starts_at <= self._now:
            raise BusinessRuleError(
                "Cannot add seats to an event that has already started", code="EVENT_ALREADY_STARTED"
            )
        return self._events.increment_seats(event, seats)

    def delete(self, event_id: int) -> None:
        """Delete an event, unless customers still hold confirmed bookings for it."""
        event = self.get(event_id)
        if self._events.has_confirmed_bookings(event.id):
            raise ConflictError(
                "This event has confirmed bookings; they must be cancelled before it can be deleted",
                code="EVENT_HAS_BOOKINGS",
            )
        self._events.delete(event)

    def list_upcoming(self) -> list[Event]:
        """Events that have not started yet, soonest first."""
        return self._events.list_starting_after(self._now)

    def search(self, criteria: EventSearchParams) -> list[Event]:
        """Upcoming events matching every given criterion, soonest first."""
        return self._events.search(criteria, starting_after=self._now)

    def get(self, event_id: int) -> Event:
        event = self._events.get(event_id)
        if event is None:
            raise NotFoundError("Event not found", code="EVENT_NOT_FOUND")
        return event

    def _ensure_starts_in_future(self, starts_at: datetime) -> None:
        if starts_at <= self._now:
            raise BusinessRuleError("Event start time must be in the future", code="EVENT_START_IN_PAST")

    def _ensure_code_is_free(self, code: str) -> None:
        if self._events.get_by_code(code) is not None:
            raise _code_taken(code)

    def _commit_unique(self, persist: Callable[[], Event], *, code: str) -> Event:
        """Run `persist`; if a concurrent writer took the code first, report a clean 409.

        The pre-check above gives friendly errors in the common case; the
        database unique constraint is what actually guarantees uniqueness.
        """
        try:
            return persist()
        except IntegrityError as exc:
            self._events.rollback()
            if "code" in str(exc.orig).lower():
                raise _code_taken(code) from exc
            raise
