"""Application configuration.

Secrets are read from environment variables (or a .env file) and are never
logged, serialized, or returned to clients.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

# load_dotenv() searches upward from this file, so it picks up
# backend/.env first and the repository-root .env as a fallback.
load_dotenv(Path(__file__).resolve().parent.parent / ".env")

_DEFAULT_MODEL = "gpt-4o-mini"


@dataclass(frozen=True)
class Settings:
    tavily_api_key: str | None
    openai_api_key: str | None
    model: str
    # Per-step wall-clock limits so a hung provider cannot stall the pipeline.
    step_timeout_seconds: int
    scrape_timeout_seconds: int
    scrape_max_chars: int
    # Bounded retries for transient provider/network failures.
    max_retries: int
    cors_origins: list[str]

    @property
    def tavily_configured(self) -> bool:
        return bool(self.tavily_api_key)

    @property
    def openai_configured(self) -> bool:
        return bool(self.openai_api_key)


def _first_env(*names: str) -> str | None:
    for name in names:
        value = os.getenv(name)
        if value and value.strip():
            return value.strip()
    return None


def load_settings() -> Settings:
    origins_raw = os.getenv("CORS_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000")
    origins = [o.strip() for o in origins_raw.split(",") if o.strip()]

    return Settings(
        tavily_api_key=_first_env("TAVILY_API_KEY"),
        openai_api_key=_first_env("OPENAI_API_KEY"),
        model=os.getenv("RESEARCHMIND_MODEL", _DEFAULT_MODEL).strip() or _DEFAULT_MODEL,
        step_timeout_seconds=int(os.getenv("STEP_TIMEOUT_SECONDS", "180")),
        scrape_timeout_seconds=int(os.getenv("SCRAPE_TIMEOUT_SECONDS", "12")),
        scrape_max_chars=int(os.getenv("SCRAPE_MAX_CHARS", "8000")),
        max_retries=int(os.getenv("MAX_RETRIES", "3")),
        cors_origins=origins,
    )


settings = load_settings()
