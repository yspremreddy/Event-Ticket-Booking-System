"""Booking endpoints (all require an authenticated user)."""

from fastapi import APIRouter, Depends, status

from app.api.deps import BookingServiceDep, CurrentUserDep, NowDep, get_current_user
from app.schemas.bookings import BookingOut, BookTicketsRequest

router = APIRouter(prefix="/api", tags=["bookings"], dependencies=[Depends(get_current_user)])


@router.post("/events/{event_id}/book", status_code=status.HTTP_201_CREATED, response_model=BookingOut)
def book_tickets(
    event_id: int, payload: BookTicketsRequest, user: CurrentUserDep, bookings: BookingServiceDep, now: NowDep
) -> BookingOut:
    """Book tickets for an upcoming event; seats available drop by the number booked."""
    booking = bookings.book(user, event_id, payload.tickets)
    return BookingOut.from_booking(booking, now=now)


@router.get("/bookings/me", response_model=list[BookingOut])
def my_bookings(user: CurrentUserDep, bookings: BookingServiceDep, now: NowDep) -> list[BookingOut]:
    """The logged-in user's bookings, newest first."""
    return [BookingOut.from_booking(booking, now=now) for booking in bookings.list_for_user(user)]


@router.post("/bookings/{booking_id}/cancel", response_model=BookingOut)
def cancel_booking(booking_id: int, user: CurrentUserDep, bookings: BookingServiceDep, now: NowDep) -> BookingOut:
    """Cancel one of your own bookings before the event starts; its tickets go back on sale."""
    return BookingOut.from_booking(bookings.cancel(user, booking_id), now=now)
