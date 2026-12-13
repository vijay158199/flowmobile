"""Response and request models for workspace resources. Secrets are never part of any model."""

import uuid
from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, field_validator


class _Out(BaseModel):
    model_config = ConfigDict(from_attributes=True)


class WorkflowCreate(BaseModel):
    # Optional client-chosen id, so a workflow created offline keeps its id when it syncs.
    id: uuid.UUID | None = None
    name: str = Field(min_length=1, max_length=200)
    description: str = Field(default="", max_length=2000)

    @field_validator("name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name is required")
        return v


class WorkflowUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    description: str | None = Field(default=None, max_length=2000)

    @field_validator("name")
    @classmethod
    def _strip(cls, v: str | None) -> str | None:
        if v is None:
            return v
        v = v.strip()
        if not v:
            raise ValueError("Name is required")
        return v


class WorkflowOut(_Out):
    id: uuid.UUID
    name: str
    description: str
    tags: list[str]
    is_active: bool
    node_count: int = 0
    created_at: datetime
    updated_at: datetime


class DraftOut(BaseModel):
    draft: dict
    draft_rev: int
    updated_at: datetime


class DraftIn(BaseModel):
    draft: dict
    base_rev: int = Field(ge=0)
    # Overwrite even if the server copy changed since base_rev (the user chose "keep mine").
    force: bool = False


class ExecutionOut(_Out):
    id: uuid.UUID
    workflow_id: uuid.UUID
    workflow_name: str
    mode: str
    status: str
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None


class CredentialOut(_Out):
    id: uuid.UUID
    name: str
    type: str
    last_used_at: datetime | None
    created_at: datetime


class AgentOut(_Out):
    id: uuid.UUID
    name: str
    model: dict
    max_iterations: int
    created_at: datetime
    updated_at: datetime


class TemplateOut(_Out):
    id: uuid.UUID
    slug: str
    name: str
    category: str
    description: str
    required_credentials: list[str]


class Page[T](BaseModel):
    items: list[T]
    total: int


class DashboardOut(BaseModel):
    workflows: int
    active_workflows: int
    credentials: int
    agents: int
    executions_7d: int
    executions_by_status_7d: dict[
        Literal["queued", "running", "succeeded", "failed", "cancelled", "timed_out"], int
    ]
    recent_workflows: list[WorkflowOut]
    recent_executions: list[ExecutionOut]
