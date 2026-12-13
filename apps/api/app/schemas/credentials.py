import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, Field, field_validator


class CredentialIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    type: str = Field(min_length=1, max_length=64)
    data: dict[str, Any]

    @field_validator("name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Name can't be blank")
        return v


class CredentialPatch(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=200)
    # Only the fields being changed. A secret left out keeps its stored value.
    data: dict[str, Any] | None = None


class CredentialDetail(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    name: str
    type: str
    last_used_at: datetime | None
    created_at: datetime
    updated_at: datetime
    # Non-secret field values (host, base URL...) so the edit form can show them. Never secrets.
    public: dict[str, Any] = {}
    # Which secret fields have a stored value, so the form can say "saved" without revealing it.
    secrets_set: list[str] = []
