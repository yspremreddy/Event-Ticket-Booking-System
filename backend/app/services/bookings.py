"""Booking use cases and their business rules."""

from datetime import datetime

from app.core.errors import BusinessRuleError, NotFoundError, PermissionDeniedError
from app.models.booking import Booking, BookingStatus
from app.models.user import User
from app.repositories.bookings import BookingRepository
from app.repositories.events import EventRepository


class BookingService:
    def __init__(self, events: EventRepository, bookings: BookingRepository, *, now: datetime) -> None:
        self._events = events
        self._bookings = bookings
        self._now = now

    def book(self, user: User, event_id: int, tickets: int) -> Booking:
        """Book `tickets` seats for `user`.

        Seats are taken with one atomic conditional UPDATE and the booking row
        is inserted in the same transaction, so either both happen or neither.
        """
        unit_price = self._events.try_reserve_seats(event_id, tickets, now=self._now)
        if unit_price is None:
            self._bookings.rollback()
            raise self._why_seats_unavailable(event_id)

        booking = self._bookings.add(
            Booking(
                user_id=user.id,
                event_id=event_id,
                tickets=tickets,
                unit_price=unit_price,
                total_price=unit_price * tickets,
                status=BookingStatus.CONFIRMED,
                booked_at=self._now,
            )
        )
        self._bookings.commit()
        return booking

    def cancel(self, user: User, booking_id: int) -> Booking:
        """Cancel `user`'s booking before its event starts, returning the tickets to the event."""
        booking = self._bookings.get(booking_id)
        if booking is None:
            raise NotFoundError("Booking not found", code="BOOKING_NOT_FOUND")
        if booking.user_id != user.id:
            raise PermissionDeniedError("You can only cancel your own bookings", code="NOT_BOOKING_OWNER")
        if booking.status is BookingStatus.CANCELLED:
            raise _already_cancelled()
        if booking.event.starts_at <= self._now:
            raise BusinessRuleError(
                "This event has already started; the booking can no longer be cancelled", code="EVENT_ALREADY_STARTED"
            )

        # Status flip and seat release commit together; the conditional flip
        # guarantees seats are returned at most once even under concurrency.
        if not self._bookings.try_mark_cancelled(booking.id, now=self._now):
            self._bookings.rollback()
            raise _already_cancelled()
        self._events.release_seats(booking.event_id, booking.tickets)
        self._bookings.commit()
        return self._bookings.refresh(booking)

    def list_for_user(self, user: User) -> list[Booking]:
        return self._bookings.list_for_user(user.id)

    def _why_seats_unavailable(self, event_id: int) -> Exception:
        """Explain a failed reservation with the most specific error."""
        event = self._events.get(event_id)
        if event is None:
            return NotFoundError("Event not found", code="EVENT_NOT_FOUND")
        if event.starts_at <= self._now:
            return BusinessRuleError(
                "This event has already started and can no longer be booked", code="EVENT_ALREADY_STARTED"
            )
        if event.seats_available == 0:
            return BusinessRuleError("This event is sold out", code="EVENT_SOLD_OUT")
        return BusinessRuleError(f"Only {event.seats_available} seats left for this event", code="NOT_ENOUGH_SEATS")


def _already_cancelled() -> BusinessRuleError:
    return BusinessRuleError("This booking has already been cancelled", code="BOOKING_ALREADY_CANCELLED")
