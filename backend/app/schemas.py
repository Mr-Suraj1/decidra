"""Pydantic request/response schemas for the ResearchMind API."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field

StepKey = Literal["search", "reader", "writer", "critic"]
StepStatus = Literal["pending", "running", "completed", "failed"]


# ── Requests ──────────────────────────────────────────────────────────
class ResearchRequest(BaseModel):
    topic: str = Field(min_length=3, max_length=300, examples=["CRISPR gene editing in 2025"])
    search_depth: Literal["basic", "advanced"] = "basic"
    max_results: int = Field(default=5, ge=3, le=10, description="Tavily results per search")
    max_revisions: int = Field(
        default=1, ge=0, le=2, description="Bounded writer/critic revision passes"
    )


# ── Responses ─────────────────────────────────────────────────────────
class Source(BaseModel):
    title: str
    url: str
    snippet: str = ""
    published_date: str | None = None


class StepState(BaseModel):
    key: str
    label: str
    status: StepStatus = "pending"
    message: str = ""


class ResearchResult(BaseModel):
    topic: str
    report: str
    sources: list[Source] = Field(default_factory=list)
    scraped_content: str = ""
    critique: str = ""
    score: int | None = None
    revisions: int = 0
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class ResearchSession(BaseModel):
    id: str
    status: Literal["running", "completed", "failed"] = "running"
    topic: str
    steps: list[StepState] = Field(default_factory=list)
    result: ResearchResult | None = None
    error: str | None = None


class HealthResponse(BaseModel):
    status: str
    version: str
    services: dict[str, bool]


# ── SSE events ────────────────────────────────────────────────────────
# Emitted by the pipeline as it works; consumed by the frontend.
class PipelineEvent(BaseModel):
    type: Literal[
        "step_started", "step_completed", "step_failed",
        "revision_started", "revision_completed",
        "completed", "error",
    ]
    step: StepKey | None = None
    message: str = ""
    sources: list[Source] = Field(default_factory=list)
    result: ResearchResult | None = None
    error: str | None = None
