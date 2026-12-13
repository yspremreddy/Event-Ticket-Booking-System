"""PUT /api/events/{id} (admin only, partial update)"""

from datetime import UTC, datetime, timedelta

import pytest
from fastapi.testclient import TestClient

from app.repositories.events import EventRepository
from tests.factories import event_payload, future


def url(event_id: int) -> str:
    return f"/api/events/{event_id}"


class TestUpdateEventSuccess:
    def test_updates_only_the_given_fields(self, client: TestClient, admin_headers, create_event) -> None:
        event = create_event()

        response = client.put(url(event["id"]), json={"name": "Rock Night II", "price": 55.5}, headers=admin_headers)

        assert response.status_code == 200
        assert response.json() == {**event, "name": "Rock Night II", "price": 55.5}

    def test_change_is_persisted(self, client: TestClient, admin_headers, create_event, user_headers) -> None:
        event = create_event()
        client.put(url(event["id"]), json={"venue": "Open Air Park"}, headers=admin_headers)

        assert client.get(url(event["id"]), headers=user_headers).json()["venue"] == "Open Air Park"

    def test_can_change_code_to_a_new_unique_code(self, client: TestClient, admin_headers, create_event) -> None:
        event = create_event(code="ROCK-2027")

        response = client.put(url(event["id"]), json={"code": "rock-2028"}, headers=admin_headers)

        assert response.status_code == 200
        assert response.json()["code"] == "ROCK-2028"

    def test_resubmitting_its_own_code_is_not_a_conflict(self, client: TestClient, admin_headers, create_event) -> None:
        event = create_event(code="ROCK-2027")

        response = client.put(url(event["id"]), json={"code": "rock-2027", "name": "Same code"}, headers=admin_headers)

        assert response.status_code == 200

    def test_can_reschedule_to_another_future_time(self, client: TestClient, admin_headers, create_event) -> None:
        event = create_event()
        new_start = future(days=60)

        response = client.put(url(event["id"]), json={"starts_at": new_start.isoformat()}, headers=admin_headers)

        assert datetime.fromisoformat(response.json()["starts_at"]) == new_start

    def test_can_correct_seat_count(self, client: TestClient, admin_headers, create_event) -> None:
        event = create_event(seats_available=100)

        response = client.put(url(event["id"]), json={"seats_available": 80}, headers=admin_headers)

        assert response.json()["seats_available"] == 80


class TestUpdateEventRules:
    def test_code_taken_by_another_event_is_rejected(self, client: TestClient, admin_headers, create_event) -> None:
        create_event(code="JAZZ-1")
        event = create_event(code="ROCK-1")

        response = client.put(url(event["id"]), json={"code": "jazz-1"}, headers=admin_headers)

        assert response.status_code == 409
        assert response.json()["code"] == "EVENT_CODE_EXISTS"

    def test_rejected_update_changes_nothing(
        self, client: TestClient, admin_headers, create_event, user_headers
    ) -> None:
        create_event(code="JAZZ-1")
        event = create_event(code="ROCK-1")

        client.put(url(event["id"]), json={"code": "JAZZ-1", "name": "Hijacked"}, headers=admin_headers)

        assert client.get(url(event["id"]), headers=user_headers).json() == event

    def test_moving_start_time_into_the_past_is_rejected(self, client: TestClient, admin_headers, create_event) -> None:
        event = create_event()
        past = (datetime.now(UTC) - timedelta(hours=1)).isoformat()

        response = client.put(url(event["id"]), json={"starts_at": past}, headers=admin_headers)

        assert response.status_code == 400
        assert response.json()["code"] == "EVENT_START_IN_PAST"


class TestUpdateEventValidation:
    def test_empty_update_is_rejected(self, client: TestClient, admin_headers, create_event) -> None:
        event = create_event()

        response = client.put(url(event["id"]), json={}, headers=admin_headers)

        assert response.status_code == 422

    @pytest.mark.parametrize(
        "changes",
        [{"name": None}, {"price": -5}, {"seats_available": -1}, {"category": "circus"}, {"code": "x"}],
        ids=lambda c: f"{next(iter(c))}={next(iter(c.values()))!r}",
    )
    def test_invalid_values_are_rejected(self, client: TestClient, admin_headers, create_event, changes) -> None:
        event = create_event()

        response = client.put(url(event["id"]), json=changes, headers=admin_headers)

        assert response.status_code == 422


class TestUpdateEventAccess:
    def test_unknown_event_returns_404(self, client: TestClient, admin_headers) -> None:
        response = client.put(url(9999), json={"name": "Ghost"}, headers=admin_headers)

        assert response.status_code == 404

    def test_regular_user_is_forbidden(self, client: TestClient, create_event, user_headers) -> None:
        event = create_event()

        assert client.put(url(event["id"]), json={"name": "X"}, headers=user_headers).status_code == 403

    def test_anonymous_request_is_rejected(self, client: TestClient) -> None:
        assert client.put(url(1), json={"name": "X"}).status_code == 401


class TestConcurrentDuplicateCodes:
    """If two admins race, the DB unique constraint is the final arbiter: still a clean 409."""

    @pytest.fixture
    def skip_precheck(self, monkeypatch: pytest.MonkeyPatch) -> None:
        # Simulate the race: the "is this code free?" lookup sees nothing.
        monkeypatch.setattr(EventRepository, "get_by_code", lambda self, code: None)

    def test_create_race_returns_409(self, client: TestClient, admin_headers, create_event, skip_precheck) -> None:
        create_event(code="ROCK-1")

        response = client.post("/api/events", json=event_payload(code="ROCK-1"), headers=admin_headers)

        assert response.status_code == 409
        assert response.json()["code"] == "EVENT_CODE_EXISTS"

    def test_update_race_returns_409(self, client: TestClient, admin_headers, create_event, skip_precheck) -> None:
        create_event(code="JAZZ-1")
        event = create_event(code="ROCK-1")

        response = client.put(url(event["id"]), json={"code": "JAZZ-1"}, headers=admin_headers)

        assert response.status_code == 409
