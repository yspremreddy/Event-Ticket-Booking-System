"""/api/events endpoints.

Every route needs an authenticated user; writes additionally need an admin.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, Query, status

from app.api.deps import AdminUserDep, EventServiceDep, get_current_user
from app.schemas.events import AddSeatsRequest, EventCreate, EventOut, EventSearchParams, EventUpdate

router = APIRouter(prefix="/api/events", tags=["events"], dependencies=[Depends(get_current_user)])


@router.post("", status_code=status.HTTP_201_CREATED, response_model=EventOut)
def create_event(payload: EventCreate, events: EventServiceDep, _: AdminUserDep) -> EventOut:
    """Create a new event (admin only)."""
    return EventOut.model_validate(events.create(payload))


@router.get("", response_model=list[EventOut])
def list_upcoming_events(events: EventServiceDep) -> list[EventOut]:
    """All events that have not started yet, soonest first."""
    return [EventOut.model_validate(event) for event in events.list_upcoming()]


# Declared before "/{event_id}" so "search" is not parsed as an id.
@router.get("/search", response_model=list[EventOut])
def search_events(criteria: Annotated[EventSearchParams, Query()], events: EventServiceDep) -> list[EventOut]:
    """Search upcoming events by name, venue, category, date range and price range."""
    return [EventOut.model_validate(event) for event in events.search(criteria)]


@router.get("/{event_id}", response_model=EventOut)
def get_event(event_id: int, events: EventServiceDep) -> EventOut:
    """A single event by id (including past events, e.g. for booking history)."""
    return EventOut.model_validate(events.get(event_id))


@router.put("/{event_id}", response_model=EventOut)
def update_event(event_id: int, payload: EventUpdate, events: EventServiceDep, _: AdminUserDep) -> EventOut:
    """Update some or all of an event's details (admin only)."""
    return EventOut.model_validate(events.update(event_id, payload))


@router.delete("/{event_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_event(event_id: int, events: EventServiceDep, _: AdminUserDep) -> None:
    """Delete an event (admin only)."""
    events.delete(event_id)


@router.post("/{event_id}/add-seats", response_model=EventOut)
def add_seats(event_id: int, payload: AddSeatsRequest, events: EventServiceDep, _: AdminUserDep) -> EventOut:
    """Increase the number of seats available for an event (admin only)."""
    return EventOut.model_validate(events.add_seats(event_id, payload.seats))
