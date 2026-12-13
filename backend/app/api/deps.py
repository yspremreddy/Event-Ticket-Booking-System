"""FastAPI dependencies shared by the routers."""

from collections.abc import Iterator
from datetime import datetime, timedelta
from typing import Annotated

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.clock import utc_now
from app.core.config import Settings
from app.core.errors import AuthenticationError, PermissionDeniedError
from app.models.user import User
from app.repositories.bookings import BookingRepository
from app.repositories.events import EventRepository
from app.repositories.users import UserRepository
from app.services.auth import AuthService
from app.services.bookings import BookingService
from app.services.events import EventService


def get_session(request: Request) -> Iterator[Session]:
    """One database session per request, closed when the request ends."""
    with request.app.state.session_factory() as session:
        yield session


SessionDep = Annotated[Session, Depends(get_session)]


def get_settings_from_app(request: Request) -> Settings:
    return request.app.state.settings


SettingsDep = Annotated[Settings, Depends(get_settings_from_app)]


def get_auth_service(session: SessionDep, settings: SettingsDep) -> AuthService:
    return AuthService(
        UserRepository(session),
        token_secret=settings.jwt_secret,
        token_ttl=timedelta(minutes=settings.access_token_expire_minutes),
    )


AuthServiceDep = Annotated[AuthService, Depends(get_auth_service)]

# auto_error=False: we raise our own 401 so the error body keeps its usual shape.
_bearer_scheme = HTTPBearer(auto_error=False, description="JWT from POST /api/auth/login")


def get_current_user(
    auth: AuthServiceDep,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(_bearer_scheme)],
) -> User:
    """Require a valid bearer token and return the authenticated user."""
    if credentials is None:
        raise AuthenticationError("Authentication required")
    return auth.user_from_token(credentials.credentials.strip())


CurrentUserDep = Annotated[User, Depends(get_current_user)]


def require_admin(current_user: CurrentUserDep) -> User:
    """Allow the request only for admin users."""
    if not current_user.is_admin:
        raise PermissionDeniedError("Admin privileges required", code="ADMIN_ONLY")
    return current_user


AdminUserDep = Annotated[User, Depends(require_admin)]


def get_now() -> datetime:
    """Current UTC time; override in tests to pin the clock."""
    return utc_now()


NowDep = Annotated[datetime, Depends(get_now)]


def get_event_service(session: SessionDep, now: NowDep) -> EventService:
    return EventService(EventRepository(session), now=now)


EventServiceDep = Annotated[EventService, Depends(get_event_service)]


def get_booking_service(session: SessionDep, now: NowDep) -> BookingService:
    return BookingService(EventRepository(session), BookingRepository(session), now=now)


BookingServiceDep = Annotated[BookingService, Depends(get_booking_service)]
