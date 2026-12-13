"""Application entry point.

`create_app` is an app factory so tests can build an isolated instance
(with their own settings and database) instead of sharing a global one.
"""

from collections.abc import AsyncIterator
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

import app.models  # noqa: F401  (registers all tables on Base.metadata)
from app.api.routes import auth, bookings, events
from app.core.config import Settings, get_settings
from app.core.errors import register_error_handlers
from app.db.base import Base
from app.db.session import create_db_engine, create_session_factory


def create_app(settings: Settings | None = None) -> FastAPI:
    """Build and configure the FastAPI application."""
    settings = settings or get_settings()
    engine = create_db_engine(settings.database_url)

    @asynccontextmanager
    async def lifespan(_: FastAPI) -> AsyncIterator[None]:
        if settings.create_tables_on_startup:
            Base.metadata.create_all(engine)
        yield
        engine.dispose()

    app = FastAPI(title="Event Ticket Booking API", version="0.1.0", lifespan=lifespan)
    app.state.settings = settings
    app.state.engine = engine
    app.state.session_factory = create_session_factory(engine)

    if settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=settings.cors_origins,
            allow_methods=["GET", "POST", "PUT", "DELETE"],
            allow_headers=["Authorization", "Content-Type"],
        )
    register_error_handlers(app)
    app.include_router(auth.router)
    app.include_router(events.router)
    app.include_router(bookings.router)

    @app.get("/api/health", tags=["health"])
    def health() -> dict[str, str]:
        """Liveness probe used by tests, Docker and deployment platforms."""
        return {"status": "ok"}

    return app


# ASGI entry point for `uvicorn app.main:app`.
app = create_app()
