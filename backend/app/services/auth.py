"""Authentication use cases: registration and login."""

from datetime import timedelta

from app.core.errors import AuthenticationError, ConflictError
from app.core.security import (
    InvalidTokenError,
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)
from app.models.user import User, UserRole
from app.repositories.users import UserRepository
from app.schemas.auth import LoginRequest, RegisterRequest, TokenOut, UserOut

# Verifying against a real hash when the email is unknown keeps the response
# time similar to a wrong password, so timing does not reveal which emails exist.
_DUMMY_HASH = hash_password("dummy-password-for-timing-safety")


class AuthService:
    def __init__(self, users: UserRepository, *, token_secret: str, token_ttl: timedelta) -> None:
        self._users = users
        self._token_secret = token_secret
        self._token_ttl = token_ttl

    def register(self, data: RegisterRequest) -> User:
        """Create a regular user account. Admins are never created here."""
        if self._users.get_by_email(data.email) is not None:
            raise ConflictError("This email is already registered", code="EMAIL_ALREADY_REGISTERED")

        user = User(
            email=data.email,
            full_name=data.full_name,
            password_hash=hash_password(data.password),
            role=UserRole.USER,
        )
        return self._users.add(user)

    def create_or_promote_admin(self, data: RegisterRequest) -> tuple[User, bool]:
        """Ensure an admin account exists for `data.email`.

        Returns the user and whether it was newly created. An existing user
        is promoted and keeps their current password.
        """
        existing = self._users.get_by_email(data.email)
        if existing is not None:
            existing.role = UserRole.ADMIN
            return self._users.save(existing), False

        admin = User(
            email=data.email,
            full_name=data.full_name,
            password_hash=hash_password(data.password),
            role=UserRole.ADMIN,
        )
        return self._users.add(admin), True

    def login(self, data: LoginRequest) -> TokenOut:
        """Exchange valid credentials for a signed access token."""
        user = self._users.get_by_email(data.email)
        password_ok = verify_password(data.password, user.password_hash if user else _DUMMY_HASH)
        if user is None or not password_ok:
            raise AuthenticationError("Invalid email or password", code="INVALID_CREDENTIALS")

        token = create_access_token(subject=str(user.id), secret=self._token_secret, expires_in=self._token_ttl)
        return TokenOut(
            access_token=token,
            expires_in=int(self._token_ttl.total_seconds()),
            user=UserOut.model_validate(user),
        )

    def user_from_token(self, token: str) -> User:
        """Resolve a bearer token to a live user account.

        The user is re-read from the database on every request, so role
        changes and deleted accounts take effect immediately.
        """
        invalid = AuthenticationError("Invalid or expired token", code="INVALID_TOKEN")
        try:
            subject = decode_access_token(token, secret=self._token_secret)
        except InvalidTokenError:
            raise invalid from None
        if not subject.isdigit():
            raise invalid
        user = self._users.get_by_id(int(subject))
        if user is None:
            raise invalid
        return user
