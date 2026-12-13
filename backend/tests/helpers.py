"""Small API helpers shared by test modules."""

from typing import Any

from fastapi.testclient import TestClient


def book(client: TestClient, event_id: int, headers: dict[str, str], tickets: int = 1) -> dict[str, Any]:
    """Book tickets through the API, asserting success, and return the booking JSON."""
    response = client.post(f"/api/events/{event_id}/book", json={"tickets": tickets}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def seats_left(client: TestClient, event_id: int, headers: dict[str, str]) -> int:
    return client.get(f"/api/events/{event_id}", headers=headers).json()["seats_available"]
