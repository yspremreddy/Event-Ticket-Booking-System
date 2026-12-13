"""Application settings, read from environment variables (or a .env file)."""

from functools import lru_cache
from typing import Annotated

from pydantic import field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+psycopg://tickets:tickets@localhost:5432/tickets"
    jwt_secret: str = "dev-only-secret-change-me-in-production-please"
    access_token_expire_minutes: int = 60
    # Convenience for local dev and tests; production uses migrations.
    create_tables_on_startup: bool = True
    # Browser origins allowed to call the API cross-origin (e.g. a separately hosted SPA).
    # Env var: CORS_ORIGINS="https://app.example.com,https://admin.example.com"
    cors_origins: Annotated[list[str], NoDecode] = []

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
