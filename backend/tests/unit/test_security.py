"""Unit tests for password hashing and JWT helpers."""

from datetime import timedelta

import pytest

from app.core.security import (
    InvalidTokenError,
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)

SECRET = "unit-test-secret-that-is-long-enough-for-hs256"


class TestPasswordHashing:
    def test_hash_is_not_the_plain_password(self) -> None:
        assert hash_password("s3cret-pass") != "s3cret-pass"

    def test_correct_password_verifies(self) -> None:
        hashed = hash_password("s3cret-pass")

        assert verify_password("s3cret-pass", hashed) is True

    def test_wrong_password_does_not_verify(self) -> None:
        hashed = hash_password("s3cret-pass")

        assert verify_password("wrong-pass", hashed) is False

    def test_same_password_hashes_differently_each_time(self) -> None:
        assert hash_password("s3cret-pass") != hash_password("s3cret-pass")


class TestAccessTokens:
    def test_token_round_trips_subject(self) -> None:
        token = create_access_token(subject="42", secret=SECRET, expires_in=timedelta(minutes=5))

        assert decode_access_token(token, secret=SECRET) == "42"

    def test_expired_token_is_rejected(self) -> None:
        token = create_access_token(subject="42", secret=SECRET, expires_in=timedelta(seconds=-1))

        with pytest.raises(InvalidTokenError):
            decode_access_token(token, secret=SECRET)

    def test_token_signed_with_other_secret_is_rejected(self) -> None:
        token = create_access_token(
            subject="42", secret="a-completely-different-secret-of-decent-size", expires_in=timedelta(minutes=5)
        )

        with pytest.raises(InvalidTokenError):
            decode_access_token(token, secret=SECRET)

    def test_garbage_token_is_rejected(self) -> None:
        with pytest.raises(InvalidTokenError):
            decode_access_token("not-a-jwt", secret=SECRET)
