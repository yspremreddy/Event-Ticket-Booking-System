"""GET /api/events/search"""

from datetime import timedelta

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from tests.factories import future, insert_event

SEARCH_URL = "/api/events/search"


@pytest.fixture
def catalogue(create_event) -> dict[str, dict]:
    """A small, varied set of upcoming events."""
    return {
        "rock": create_event(
            code="ROCK-1",
            name="Rock Night",
            venue="City Arena",
            category="concert",
            starts_at=future(days=5).isoformat(),
            price=50,
        ),
        "jazz": create_event(
            code="JAZZ-1",
            name="Jazz Evening",
            venue="Blue Note Club",
            category="concert",
            starts_at=future(days=15).isoformat(),
            price=30,
        ),
        "pycon": create_event(
            code="PYCON-1",
            name="PyCon India",
            venue="City Convention Centre",
            category="conference",
            starts_at=future(days=25).isoformat(),
            price=120,
        ),
        "final": create_event(
            code="CUP-FINAL",
            name="Cup Final",
            venue="National Stadium",
            category="sports",
            starts_at=future(days=40).isoformat(),
            price=80,
        ),
    }


def assert_rejected_because(response, reason: str) -> None:
    """422 whose error names `reason` (a field name or a rule message)."""
    assert response.status_code == 422, response.text
    errors = response.json()["errors"]
    assert any(reason in err["loc"] or reason in err["msg"] for err in errors), errors


def codes(response) -> list[str]:
    assert response.status_code == 200, response.text
    return [event["code"] for event in response.json()]


class TestTextFilters:
    def test_name_matches_case_insensitive_substring(self, client: TestClient, catalogue, user_headers) -> None:
        assert codes(client.get(SEARCH_URL, params={"name": "jAzZ"}, headers=user_headers)) == ["JAZZ-1"]

    def test_venue_matches_substring(self, client: TestClient, catalogue, user_headers) -> None:
        response = client.get(SEARCH_URL, params={"venue": "city"}, headers=user_headers)

        assert codes(response) == ["ROCK-1", "PYCON-1"]

    def test_q_matches_name_or_venue(self, client: TestClient, catalogue, user_headers) -> None:
        response = client.get(SEARCH_URL, params={"q": "night"}, headers=user_headers)
        assert codes(response) == ["ROCK-1"]

        response = client.get(SEARCH_URL, params={"q": "stadium"}, headers=user_headers)
        assert codes(response) == ["CUP-FINAL"]

    def test_wildcard_characters_are_matched_literally(self, client: TestClient, create_event, user_headers) -> None:
        create_event(code="DEAL-1", name="100% Comedy")
        create_event(code="DEAL-2", name="1000 Laughs")

        assert codes(client.get(SEARCH_URL, params={"name": "100%"}, headers=user_headers)) == ["DEAL-1"]
        assert codes(client.get(SEARCH_URL, params={"name": "_"}, headers=user_headers)) == []


class TestCategoryFilter:
    def test_filters_by_category(self, client: TestClient, catalogue, user_headers) -> None:
        response = client.get(SEARCH_URL, params={"category": "concert"}, headers=user_headers)

        assert codes(response) == ["ROCK-1", "JAZZ-1"]

    def test_unknown_category_is_rejected(self, client: TestClient, user_headers) -> None:
        response = client.get(SEARCH_URL, params={"category": "opera"}, headers=user_headers)

        assert_rejected_because(response, "category")


class TestDateRangeFilter:
    def test_filters_by_inclusive_date_range(self, client: TestClient, catalogue, user_headers) -> None:
        params = {"date_from": catalogue["jazz"]["starts_at"], "date_to": catalogue["pycon"]["starts_at"]}

        assert codes(client.get(SEARCH_URL, params=params, headers=user_headers)) == ["JAZZ-1", "PYCON-1"]

    def test_open_ended_ranges(self, client: TestClient, catalogue, user_headers) -> None:
        after = {"date_from": future(days=30).isoformat()}
        before = {"date_to": future(days=10).isoformat()}

        assert codes(client.get(SEARCH_URL, params=after, headers=user_headers)) == ["CUP-FINAL"]
        assert codes(client.get(SEARCH_URL, params=before, headers=user_headers)) == ["ROCK-1"]

    def test_reversed_date_range_is_rejected(self, client: TestClient, user_headers) -> None:
        params = {"date_from": future(days=10).isoformat(), "date_to": future(days=1).isoformat()}

        response = client.get(SEARCH_URL, params=params, headers=user_headers)

        assert_rejected_because(response, "date_from must not be after date_to")

    def test_naive_dates_are_rejected(self, client: TestClient, user_headers) -> None:
        response = client.get(SEARCH_URL, params={"date_from": "2030-01-01T00:00:00"}, headers=user_headers)

        assert_rejected_because(response, "date_from")


class TestPriceRangeFilter:
    def test_filters_by_inclusive_price_range(self, client: TestClient, catalogue, user_headers) -> None:
        params = {"min_price": 30, "max_price": 80}

        assert codes(client.get(SEARCH_URL, params=params, headers=user_headers)) == ["ROCK-1", "JAZZ-1", "CUP-FINAL"]

    def test_reversed_price_range_is_rejected(self, client: TestClient, user_headers) -> None:
        response = client.get(SEARCH_URL, params={"min_price": 100, "max_price": 10}, headers=user_headers)

        assert_rejected_because(response, "min_price must not be greater than max_price")

    def test_negative_price_is_rejected(self, client: TestClient, user_headers) -> None:
        response = client.get(SEARCH_URL, params={"min_price": -1}, headers=user_headers)

        assert_rejected_because(response, "min_price")


class TestCombinedAndDefaults:
    def test_filters_combine_with_and(self, client: TestClient, catalogue, user_headers) -> None:
        params = {"category": "concert", "max_price": 40}

        assert codes(client.get(SEARCH_URL, params=params, headers=user_headers)) == ["JAZZ-1"]

    def test_no_filters_returns_all_upcoming(self, client: TestClient, catalogue, user_headers) -> None:
        assert len(codes(client.get(SEARCH_URL, headers=user_headers))) == 4

    def test_past_events_never_match(self, client: TestClient, catalogue, user_headers, db_session: Session) -> None:
        insert_event(db_session, code="OLD-ROCK", name="Rock Night Classic")

        assert codes(client.get(SEARCH_URL, params={"name": "rock"}, headers=user_headers)) == ["ROCK-1"]

    def test_no_match_returns_empty_list(self, client: TestClient, catalogue, user_headers) -> None:
        assert codes(client.get(SEARCH_URL, params={"name": "ballet"}, headers=user_headers)) == []

    def test_requires_authentication(self, client: TestClient) -> None:
        assert client.get(SEARCH_URL).status_code == 401


def test_date_range_boundaries_are_inclusive(client: TestClient, create_event, user_headers) -> None:
    starts_at = future(days=7)
    create_event(code="EDGE-1", starts_at=starts_at.isoformat())
    exact = {"date_from": starts_at.isoformat(), "date_to": starts_at.isoformat()}
    just_after = {"date_from": (starts_at + timedelta(seconds=1)).isoformat()}

    assert codes(client.get(SEARCH_URL, params=exact, headers=user_headers)) == ["EDGE-1"]
    assert codes(client.get(SEARCH_URL, params=just_after, headers=user_headers)) == []
