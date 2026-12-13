"""Operational commands.

Usage:
    uv run python -m app.cli create-admin --email admin@example.com --password '...' --name 'Admin'
    uv run python -m app.cli seed-demo

Self-service registration only ever creates regular users, so this command
is the one sanctioned way to bootstrap (or promote) an administrator.
"""

import argparse
import sys
from collections.abc import Iterator, Sequence
from contextlib import contextmanager
from datetime import UTC, datetime, timedelta

from pydantic import ValidationError
from sqlalchemy.orm import Session

import app.models  # noqa: F401  (registers all tables on Base.metadata)
from app.core.config import Settings
from app.db.base import Base
from app.db.session import create_db_engine, create_session_factory
from app.repositories.users import UserRepository
from app.schemas.auth import RegisterRequest
from app.seed import seed_demo_events
from app.services.auth import AuthService


def _build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(prog="app.cli", description="Event Ticket Booking admin commands")
    commands = parser.add_subparsers(dest="command", required=True)

    create_admin = commands.add_parser("create-admin", help="Create an admin, or promote an existing user")
    create_admin.add_argument("--email", required=True)
    create_admin.add_argument("--password", required=True)
    create_admin.add_argument("--name", required=True, help="Full name")

    commands.add_parser("seed-demo", help="Add demo events (skips any that already exist)")
    return parser


@contextmanager
def _session(settings: Settings) -> Iterator[Session]:
    engine = create_db_engine(settings.database_url)
    try:
        if settings.create_tables_on_startup:
            Base.metadata.create_all(engine)
        with create_session_factory(engine)() as session:
            yield session
    finally:
        engine.dispose()


def _create_admin(args: argparse.Namespace, settings: Settings) -> int:
    try:
        details = RegisterRequest(email=args.email, password=args.password, full_name=args.name)
    except ValidationError as exc:
        print(f"Invalid admin details:\n{exc}", file=sys.stderr)
        return 1

    with _session(settings) as session:
        service = AuthService(
            UserRepository(session),
            token_secret=settings.jwt_secret,
            token_ttl=timedelta(minutes=settings.access_token_expire_minutes),
        )
        user, created = service.create_or_promote_admin(details)

    print(f"Created admin {user.email}" if created else f"Promoted {user.email} to admin")
    return 0


def _seed_demo(_: argparse.Namespace, settings: Settings) -> int:
    with _session(settings) as session:
        added = seed_demo_events(session, now=datetime.now(UTC))
    print(f"Seeded {added} events")
    return 0


COMMANDS = {"create-admin": _create_admin, "seed-demo": _seed_demo}


def main(argv: Sequence[str] | None = None) -> int:
    args = _build_parser().parse_args(argv)
    # Fresh Settings (not the cached app instance) so env changes are honoured.
    return COMMANDS[args.command](args, Settings())


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
