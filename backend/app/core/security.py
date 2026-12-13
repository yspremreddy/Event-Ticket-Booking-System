"""Password hashing and JWT access-token helpers.

Kept free of FastAPI and database concerns so it can be unit-tested in
isolation and reused by any layer that needs it.
"""

from datetime import UTC, datetime, timedelta

import jwt
from pwdlib import PasswordHash

ALGORITHM = "HS256"

# Argon2id with pwdlib's recommended parameters.
_password_hash = PasswordHash.recommended()


class InvalidTokenError(Exception):
    """Raised when an access token is malformed, tampered with or expired."""


def hash_password(plain_password: str) -> str:
    """Return a salted Argon2 hash of `plain_password`."""
    return _password_hash.hash(plain_password)


def verify_password(plain_password: str, password_hash: str) -> bool:
    """Check `plain_password` against a hash produced by `hash_password`."""
    return _password_hash.verify(plain_password, password_hash)


def create_access_token(*, subject: str, secret: str, expires_in: timedelta) -> str:
    """Create a signed JWT whose `sub` claim identifies the user."""
    issued_at = datetime.now(UTC)
    claims = {"sub": subject, "iat": issued_at, "exp": issued_at + expires_in}
    return jwt.encode(claims, secret, algorithm=ALGORITHM)


def decode_access_token(token: str, *, secret: str) -> str:
    """Validate `token` and return its subject.

    Raises:
        InvalidTokenError: if the signature, expiry or structure is invalid.
    """
    try:
        claims = jwt.decode(token, secret, algorithms=[ALGORITHM], options={"require": ["sub", "exp"]})
    except jwt.InvalidTokenError as exc:
        raise InvalidTokenError(str(exc)) from exc
    return claims["sub"]
