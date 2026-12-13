"""Persistence for users."""

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.user import User


class UserRepository:
    def __init__(self, session: Session) -> None:
        self._session = session

    def get_by_id(self, user_id: int) -> User | None:
        return self._session.get(User, user_id)

    def get_by_email(self, email: str) -> User | None:
        return self._session.scalars(select(User).where(User.email == email)).one_or_none()

    def add(self, user: User) -> User:
        """Persist a new user and commit."""
        self._session.add(user)
        self._session.commit()
        return user

    def save(self, user: User) -> User:
        """Commit changes made to an already persisted user."""
        self._session.commit()
        return user
