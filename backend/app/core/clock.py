"""The single source of "now" for business rules.

Services receive the current time as a value (via the `get_now` FastAPI
dependency) instead of calling `datetime.now()` themselves, so tests can
pin time without monkeypatching.
"""

from datetime import UTC, datetime


def utc_now() -> datetime:
    return datetime.now(UTC)
