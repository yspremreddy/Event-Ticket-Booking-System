"""GET /api/events (upcoming events) and GET /api/events/{id}"""

from datetime import timedelta

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.api.deps import get_now
from tests.factories import future, insert_event

EVENTS_URL = "/api/events"


class TestListUpcomingEvents:
    def test_lists_upcoming_events_soonest_first(self, client: TestClient, create_event, user_headers) -> None:
        later = create_event(code="LATER-1", starts_at=future(days=20).isoformat())
        sooner = create_event(code="SOON-1", starts_at=future(days=2).isoformat())

        response = client.get(EVENTS_URL, headers=user_headers)

        assert response.status_code == 200
        assert [e["id"] for e in response.json()] == [sooner["id"], later["id"]]

    def test_past_events_are_excluded(
        self, client: TestClient, create_event, user_headers, db_session: Session
    ) -> None:
        upcoming = create_event(code="NEXT-1")
        insert_event(db_session, code="PAST-1")

        response = client.get(EVENTS_URL, headers=user_headers)

        assert [e["code"] for e in response.json()] == [upcoming["code"]]

    def test_event_that_has_just_started_is_excluded(
        self, app: FastAPI, client: TestClient, create_event, user_headers
    ) -> None:
        starts_at = future(days=3)
        create_event(code="STARTS-NOW", starts_at=starts_at.isoformat())
        app.dependency_overrides[get_now] = lambda: starts_at

        response = client.get(EVENTS_URL, headers=user_headers)

        assert response.json() == []

    def test_event_starting_a_second_from_now_is_included(
        self, app: FastAPI, client: TestClient, create_event, user_headers
    ) -> None:
        starts_at = future(days=3)
        create_event(code="ALMOST", starts_at=starts_at.isoformat())
        app.dependency_overrides[get_now] = lambda: starts_at - timedelta(seconds=1)

        response = client.get(EVENTS_URL, headers=user_headers)

        assert [e["code"] for e in response.json()] == ["ALMOST"]

    def test_empty_list_when_no_events(self, client: TestClient, user_headers) -> None:
        response = client.get(EVENTS_URL, headers=user_headers)

        assert response.status_code == 200
        assert response.json() == []

    def test_requires_authentication(self, client: TestClient) -> None:
        assert client.get(EVENTS_URL).status_code == 401


class TestGetEventById:
    def test_returns_the_event(self, client: TestClient, create_event, user_headers) -> None:
        event = create_event()

        response = client.get(f"{EVENTS_URL}/{event['id']}", headers=user_headers)

        assert response.status_code == 200
        assert response.json() == event

    def test_past_event_can_still_be_fetched(self, client: TestClient, user_headers, db_session: Session) -> None:
        past = insert_event(db_session)

        response = client.get(f"{EVENTS_URL}/{past.id}", headers=user_headers)

        assert response.status_code == 200

    def test_unknown_event_returns_404(self, client: TestClient, user_headers) -> None:
        response = client.get(f"{EVENTS_URL}/9999", headers=user_headers)

        assert response.status_code == 404
        assert response.json() == {"detail": "Event not found", "code": "EVENT_NOT_FOUND"}

    def test_non_numeric_id_is_rejected(self, client: TestClient, user_headers) -> None:
        assert client.get(f"{EVENTS_URL}/abc", headers=user_headers).status_code == 422

    def test_requires_authentication(self, client: TestClient) -> None:
        assert client.get(f"{EVENTS_URL}/1").status_code == 401
