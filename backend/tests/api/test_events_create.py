"""POST /api/events (admin only)"""

from datetime import UTC, datetime, timedelta, timezone

import pytest
from fastapi.testclient import TestClient

from tests.factories import event_payload, future

EVENTS_URL = "/api/events"


class TestCreateEventSuccess:
    def test_admin_creates_event_with_all_fields(self, client: TestClient, admin_headers) -> None:
        starts_at = future(days=10)

        response = client.post(EVENTS_URL, json=event_payload(starts_at=starts_at.isoformat()), headers=admin_headers)

        assert response.status_code == 201
        body = response.json()
        assert isinstance(body["id"], int)
        assert body["code"] == "ROCK-2027"
        assert body["name"] == "Rock Night"
        assert body["venue"] == "City Arena"
        assert body["category"] == "concert"
        assert datetime.fromisoformat(body["starts_at"]) == starts_at
        assert body["price"] == 49.99
        assert body["seats_available"] == 100

    def test_code_is_trimmed_and_uppercased(self, client: TestClient, admin_headers) -> None:
        body = client.post(EVENTS_URL, json=event_payload(code="  jazz-01 "), headers=admin_headers).json()

        assert body["code"] == "JAZZ-01"

    def test_start_time_in_another_timezone_is_stored_as_utc(self, client: TestClient, admin_headers) -> None:
        ist = timezone(timedelta(hours=5, minutes=30))
        local_start = future(days=5).astimezone(ist)

        body = client.post(
            EVENTS_URL, json=event_payload(starts_at=local_start.isoformat()), headers=admin_headers
        ).json()

        stored = datetime.fromisoformat(body["starts_at"])
        assert stored == local_start
        assert stored.utcoffset() == timedelta(0)

    @pytest.mark.parametrize("category", ["concert", "conference", "sports", "theatre"])
    def test_each_supported_category_is_accepted(self, client: TestClient, admin_headers, category: str) -> None:
        response = client.post(EVENTS_URL, json=event_payload(category=category), headers=admin_headers)

        assert response.status_code == 201

    def test_free_event_with_zero_seats_is_allowed(self, client: TestClient, admin_headers) -> None:
        response = client.post(EVENTS_URL, json=event_payload(price=0, seats_available=0), headers=admin_headers)

        assert response.status_code == 201


class TestCreateEventAccess:
    def test_regular_user_is_forbidden(self, client: TestClient, user_headers) -> None:
        response = client.post(EVENTS_URL, json=event_payload(), headers=user_headers)

        assert response.status_code == 403

    def test_anonymous_request_is_rejected(self, client: TestClient) -> None:
        response = client.post(EVENTS_URL, json=event_payload())

        assert response.status_code == 401


class TestCreateEventUniqueCode:
    def test_duplicate_code_is_rejected(self, client: TestClient, admin_headers) -> None:
        client.post(EVENTS_URL, json=event_payload(code="ROCK-2027"), headers=admin_headers)

        response = client.post(EVENTS_URL, json=event_payload(code="ROCK-2027", name="Other"), headers=admin_headers)

        assert response.status_code == 409
        assert response.json() == {
            "detail": "An event with code 'ROCK-2027' already exists",
            "code": "EVENT_CODE_EXISTS",
        }

    def test_duplicate_check_ignores_case(self, client: TestClient, admin_headers) -> None:
        client.post(EVENTS_URL, json=event_payload(code="ROCK-2027"), headers=admin_headers)

        response = client.post(EVENTS_URL, json=event_payload(code="rock-2027"), headers=admin_headers)

        assert response.status_code == 409


class TestCreateEventValidation:
    @pytest.mark.parametrize(
        "overrides",
        [
            {"category": "opera"},
            {"price": -1},
            {"price": 10.999},
            {"seats_available": -5},
            {"seats_available": 1.5},
            {"seats_available": "100"},
            {"name": "   "},
            {"venue": ""},
            {"code": "no spaces!"},
            {"code": "AB"},
            {"starts_at": "2030-01-01T19:00:00"},  # naive: no timezone
            {"starts_at": "next friday"},
        ],
        ids=lambda o: f"{next(iter(o))}={next(iter(o.values()))!r}",
    )
    def test_invalid_field_is_rejected(self, client: TestClient, admin_headers, overrides) -> None:
        response = client.post(EVENTS_URL, json=event_payload(**overrides), headers=admin_headers)

        assert response.status_code == 422
        assert response.json()["code"] == "VALIDATION_ERROR"

    def test_missing_fields_are_rejected(self, client: TestClient, admin_headers) -> None:
        response = client.post(EVENTS_URL, json={}, headers=admin_headers)

        assert response.status_code == 422
        missing = {err["loc"][-1] for err in response.json()["errors"]}
        assert missing == {"code", "name", "venue", "category", "starts_at", "price", "seats_available"}

    def test_event_starting_in_the_past_is_rejected(self, client: TestClient, admin_headers) -> None:
        yesterday = (datetime.now(UTC) - timedelta(days=1)).isoformat()

        response = client.post(EVENTS_URL, json=event_payload(starts_at=yesterday), headers=admin_headers)

        assert response.status_code == 400
        assert response.json()["code"] == "EVENT_START_IN_PAST"
