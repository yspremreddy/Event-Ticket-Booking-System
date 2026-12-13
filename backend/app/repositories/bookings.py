"""Persistence for bookings."""

from datetime import datetime

from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.models.booking import Booking, BookingStatus


class BookingRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def get(self, booking_id: int) -> Booking | None:
        return self._session.get(Booking, booking_id)

    def list_for_user(self, user_id: int) -> list[Booking]:
        """A user's bookings (with their events), newest first."""
        query = select(Booking).where(Booking.user_id == user_id).order_by(Booking.booked_at.desc(), Booking.id.desc())
        return list(self._session.scalars(query))

    def add(self, booking: Booking) -> Booking:
        """Stage a new booking; it is written when the unit of work commits."""
        self._session.add(booking)
        return booking

    def try_mark_cancelled(self, booking_id: int, *, now: datetime) -> bool:
        """Atomically flip a confirmed booking to cancelled. Does not commit.

        Returns False if it was no longer confirmed, so two simultaneous
        cancellations can never both succeed (and return seats twice).
        """
        result = self._session.execute(
            update(Booking)
            .where(Booking.id == booking_id, Booking.status == BookingStatus.CONFIRMED)
            .values(status=BookingStatus.CANCELLED, cancelled_at=now)
            .execution_options(synchronize_session=False)
        )
        return result.rowcount == 1

    def refresh(self, booking: Booking) -> Booking:
        self._session.refresh(booking)
        return booking

    def commit(self) -> None:
        self._session.commit()

    def rollback(self) -> None:
        self._session.rollback()
