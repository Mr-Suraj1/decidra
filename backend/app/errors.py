"""Error types and sanitisation helpers.

The golden rule: no raw exception text, stack trace, or secret value may ever
reach the frontend.
"""

from __future__ import annotations

import re

# Patterns that look like credentials; always redacted from messages.
_SECRET_PATTERNS = (
    re.compile(r"sk-[A-Za-z0-9_\-]{8,}"),
    re.compile(r"tvly-[A-Za-z0-9_\-]{8,}"),
    re.compile(r"key\s*[:=]\s*['\"]?[A-Za-z0-9_\-]{16,}", re.IGNORECASE),
)


class AppError(Exception):
    """Base error with a safe, user-facing message."""

    status_code = 500

    def __init__(self, message: str) -> None:
        super().__init__(message)
        self.message = message


class ConfigError(AppError):
    """A required provider key is missing or invalid."""

    status_code = 503


class PipelineError(AppError):
    """A research step failed."""

    status_code = 502


class NotFoundError(AppError):
    status_code = 404


def sanitize_message(message: str) -> str:
    """Redact anything that looks like a credential from an error message."""
    for pattern in _SECRET_PATTERNS:
        message = pattern.sub("[REDACTED]", message)
    return message
