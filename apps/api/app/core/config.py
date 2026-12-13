"""Application settings, loaded from environment variables (see infra/.env.example)."""

from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    environment: Literal["development", "test", "production"] = "development"
    app_name: str = "FlowMobile"

    database_url: str = "postgresql+asyncpg://flowmobile:flowmobile@localhost:5432/flowmobile"
    redis_url: str = "redis://localhost:6379/0"

    # Secrets. No defaults in production: startup fails if they are missing or weak.
    jwt_secret: SecretStr = Field(default=SecretStr(""))
    credentials_master_key: SecretStr = Field(default=SecretStr(""))

    access_token_minutes: int = 15
    refresh_token_days: int = 30
    cookie_secure: bool = True
    cors_origins: list[str] = []

    # Auth rate limits (requests per window, per client IP)
    auth_rate_limit: int = 10
    # Refresh runs on every app open and from several tabs, so it gets a looser limit.
    refresh_rate_limit: int = 60
    auth_rate_window_seconds: int = 60

    @field_validator("cors_origins", mode="before")
    @classmethod
    def _split_origins(cls, v: object) -> object:
        if isinstance(v, str):
            return [o.strip() for o in v.split(",") if o.strip()]
        return v

    def assert_secure(self) -> None:
        """Refuse to start with missing or short secrets outside development and tests."""
        if self.environment == "production":
            if len(self.jwt_secret.get_secret_value()) < 32:
                raise RuntimeError("JWT_SECRET must be set to at least 32 characters")
            if len(self.credentials_master_key.get_secret_value()) < 32:
                raise RuntimeError("CREDENTIALS_MASTER_KEY must be set (32+ chars, base64)")
            if not self.cookie_secure:
                raise RuntimeError("COOKIE_SECURE must be true in production")


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    if not s.jwt_secret.get_secret_value() and s.environment != "production":
        # Development convenience only: a random per-process secret (tokens die on restart).
        import secrets

        s.jwt_secret = SecretStr(secrets.token_urlsafe(48))
    s.assert_secure()
    return s
