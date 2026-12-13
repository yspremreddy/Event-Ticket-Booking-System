"""Request/response models for booking endpoints."""

from datetime import datetime
from typing import Annotated, Self

from pydantic import BaseModel, ConfigDict, Field, StrictInt

from app.models.booking import Booking, BookingStatus
from app.models.event import EventCategory
from app.schemas.events import Price


class BookTicketsRequest(BaseModel):
    # Strict: 1.5, "2" and true are rejected rather than silently coerced.
    tickets: Annotated[StrictInt, Field(ge=1, le=1_000)]


class BookedEventSummary(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    venue: str
    category: EventCategory
    starts_at: datetime


class BookingOut(BaseModel):
    id: int
    tickets: int
    unit_price: Price
    total_price: Price
    status: BookingStatus
    booked_at: datetime
    cancelled_at: datetime | None
    can_cancel: bool = Field(description="True while the booking is confirmed and the event has not started")
    event: BookedEventSummary

    @classmethod
    def from_booking(cls, booking: Booking, *, now: datetime) -> Self:
        return cls(
            id=booking.id,
            tickets=booking.tickets,
            unit_price=booking.unit_price,
            total_price=booking.total_price,
            status=booking.status,
            booked_at=booking.booked_at,
            cancelled_at=booking.cancelled_at,
            can_cancel=booking.status is BookingStatus.CONFIRMED and booking.event.starts_at > now,
            event=BookedEventSummary.model_validate(booking.event),
        )
