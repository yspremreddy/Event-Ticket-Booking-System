"""Request/response models for event endpoints."""

from datetime import UTC, datetime
from decimal import Decimal
from typing import Annotated, Self

from pydantic import (
    AfterValidator,
    AwareDatetime,
    BaseModel,
    ConfigDict,
    Field,
    PlainSerializer,
    StrictInt,
    StringConstraints,
    model_validator,
)

from app.models.event import EventCategory

# Codes are compared case-insensitively by storing them uppercased.
EventCode = Annotated[
    str,
    StringConstraints(strip_whitespace=True, pattern=r"^[A-Za-z0-9-]{3,20}$"),
    AfterValidator(str.upper),  # uppercase *after* validating: StringConstraints checks the pattern first
]
Title = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=200)]
# Naive datetimes are ambiguous, so a timezone is required; everything is stored as UTC.
UTCInstant = Annotated[AwareDatetime, AfterValidator(lambda moment: moment.astimezone(UTC))]
# Money stays a Decimal internally but is sent to clients as a JSON number.
Price = Annotated[
    Decimal,
    Field(ge=0, le=1_000_000, max_digits=9, decimal_places=2),
    PlainSerializer(float, return_type=float, when_used="json"),
]
SeatCount = Annotated[StrictInt, Field(ge=0, le=1_000_000)]


class EventCreate(BaseModel):
    code: EventCode
    name: Title
    venue: Title
    category: EventCategory
    starts_at: UTCInstant
    price: Price
    seats_available: SeatCount


class EventUpdate(BaseModel):
    """Partial update: send only the fields to change. Fields may not be set to null."""

    code: EventCode | None = None
    name: Title | None = None
    venue: Title | None = None
    category: EventCategory | None = None
    starts_at: UTCInstant | None = None
    price: Price | None = None
    seats_available: SeatCount | None = None

    @model_validator(mode="after")
    def _has_changes_and_no_nulls(self) -> Self:
        if not self.model_fields_set:
            raise ValueError("Provide at least one field to update")
        nulls = sorted(field for field in self.model_fields_set if getattr(self, field) is None)
        if nulls:
            raise ValueError(f"Fields cannot be null: {', '.join(nulls)}")
        return self

    def changes(self) -> dict[str, object]:
        """Only the fields the client actually sent."""
        return self.model_dump(exclude_unset=True)


class AddSeatsRequest(BaseModel):
    seats: Annotated[StrictInt, Field(gt=0, le=1_000_000)]


class EventOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    name: str
    venue: str
    category: EventCategory
    starts_at: datetime
    price: Price
    seats_available: int


SearchText = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]


class EventSearchParams(BaseModel):
    """Query-string filters for GET /api/events/search. All optional; combined with AND."""

    q: SearchText | None = Field(default=None, description="Matches name or venue")
    name: SearchText | None = None
    venue: SearchText | None = None
    category: EventCategory | None = None
    date_from: UTCInstant | None = Field(default=None, description="Inclusive lower bound on start time")
    date_to: UTCInstant | None = Field(default=None, description="Inclusive upper bound on start time")
    min_price: Annotated[Decimal, Field(ge=0)] | None = None
    max_price: Annotated[Decimal, Field(ge=0)] | None = None

    @model_validator(mode="after")
    def _ranges_are_ordered(self) -> Self:
        if self.date_from and self.date_to and self.date_from > self.date_to:
            raise ValueError("date_from must not be after date_to")
        if self.min_price is not None and self.max_price is not None and self.min_price > self.max_price:
            raise ValueError("min_price must not be greater than max_price")
        return self
