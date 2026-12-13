"""Demo data so a fresh install has something to browse.

Events are created through EventService, so every business rule still applies,
and start times are relative to "now" so the data never goes stale.
"""

from dataclasses import dataclass
from datetime import datetime, timedelta
from decimal import Decimal

from sqlalchemy.orm import Session

from app.models.event import EventCategory
from app.repositories.events import EventRepository
from app.schemas.events import EventCreate
from app.services.events import EventService


@dataclass(frozen=True)
class DemoEvent:
    code: str
    name: str
    venue: str
    category: EventCategory
    days_ahead: int
    hour_utc: int
    price: str
    seats: int


DEMO_EVENTS: tuple[DemoEvent, ...] = (
    DemoEvent(
        "ARIJIT-27", "Arijit Singh Live", "Jawaharlal Nehru Stadium, Delhi", EventCategory.CONCERT, 12, 14, "2499", 1200
    ),
    DemoEvent(
        "PYCON-IN",
        "PyCon India",
        "Hyderabad International Convention Centre",
        EventCategory.CONFERENCE,
        30,
        4,
        "1800",
        400,
    ),
    DemoEvent(
        "IPL-FINAL", "IPL Final: Mumbai vs Chennai", "Wankhede Stadium, Mumbai", EventCategory.SPORTS, 45, 14, "3500", 8
    ),
    DemoEvent("HAMLET-NCPA", "Hamlet", "NCPA Tata Theatre, Mumbai", EventCategory.THEATRE, 9, 15, "900", 150),
    DemoEvent(
        "JAZZ-BLR", "Jazz by the Lake", "Ulsoor Lake Amphitheatre, Bengaluru", EventCategory.CONCERT, 20, 13, "750", 0
    ),
    DemoEvent(
        "REACT-BLR",
        "React Summit Bengaluru",
        "Bangalore International Exhibition Centre",
        EventCategory.CONFERENCE,
        60,
        5,
        "0",
        300,
    ),
    DemoEvent(
        "ISL-KOL",
        "ISL: Mohun Bagan vs East Bengal",
        "Salt Lake Stadium, Kolkata",
        EventCategory.SPORTS,
        16,
        14,
        "600",
        2500,
    ),
    DemoEvent(
        "COMEDY-PUNE", "Stand-up Night: Laugh Riot", "Phoenix Marketcity, Pune", EventCategory.THEATRE, 5, 16, "499", 3
    ),
)


def seed_demo_events(session: Session, *, now: datetime) -> int:
    """Create any demo events that don't exist yet; returns how many were added."""
    events = EventRepository(session)
    service = EventService(events, now=now)
    today = now.replace(minute=0, second=0, microsecond=0)
    added = 0
    for demo in DEMO_EVENTS:
        if events.get_by_code(demo.code) is not None:
            continue
        service.create(
            EventCreate(
                code=demo.code,
                name=demo.name,
                venue=demo.venue,
                category=demo.category,
                starts_at=(today + timedelta(days=demo.days_ahead)).replace(hour=demo.hour_utc),
                price=Decimal(demo.price),
                seats_available=demo.seats,
            )
        )
        added += 1
    return added
