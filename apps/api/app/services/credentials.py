"""Credential vault. Secrets go in encrypted and never come back out through the API: only the
worker decrypts them, in memory, when a run needs them (Phase 6 onwards)."""

from __future__ import annotations

import re
import uuid
from typing import Any

from engine.credentials import CREDENTIAL_TYPE_BY_ID, CredentialType
from fastapi import HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import crypto
from app.core.ids import uuid7
from app.db.models import Credential
from app.schemas.credentials import CredentialDetail

MAX_VALUE_CHARS = 20_000


def _bad(msg: str) -> HTTPException:
    return HTTPException(status_code=422, detail=msg)


def get_type(type_: str) -> CredentialType:
    ct = CREDENTIAL_TYPE_BY_ID.get(type_)
    if ct is None:
        raise _bad("Unknown credential type")
    return ct


def clean_data(
    ct: CredentialType, data: dict[str, Any], existing: dict[str, Any] | None = None
) -> dict:
    """Validate submitted values against the type's fields. With `existing`, missing or empty
    secret fields keep their stored value (the app never has them to send back)."""
    known = {f.key for f in ct.fields}
    unknown = set(data) - known
    if unknown:
        raise _bad(f"Unknown field: {sorted(unknown)[0]}")
    out: dict[str, Any] = {}
    for f in ct.fields:
        v = data.get(f.key)
        secret = f.kind in ("secret", "secret_text")
        if (v is None or v == "") and existing is not None and f.key in existing:
            if secret or f.key not in data:
                out[f.key] = existing[f.key]
                continue
        if v is None or v == "":
            if f.default is not None:
                out[f.key] = f.default
            elif f.required:
                raise _bad(f"{f.label} is required")
            continue
        if f.kind == "integer":
            if isinstance(v, str) and v.strip().lstrip("-").isdigit():
                v = int(v)
            if not isinstance(v, int) or isinstance(v, bool) or not 0 < v < 65536:
                raise _bad(f"{f.label} must be a number between 1 and 65535")
        else:
            if not isinstance(v, str):
                raise _bad(f"{f.label} must be text")
            if len(v) > MAX_VALUE_CHARS:
                raise _bad(f"{f.label} is too long")
            v = v if secret else v.strip()
            if f.kind == "select" and v not in [o.value for o in f.options]:
                raise _bad(f"{f.label}: choose one of the options")
            if f.pattern and not re.search(f.pattern, v):
                raise _bad(f.pattern_message or f"{f.label} has an invalid format")
        out[f.key] = v
    return out


def detail(row: Credential) -> CredentialDetail:
    ct = CREDENTIAL_TYPE_BY_ID.get(row.type)
    data = crypto.open_sealed(row.data_enc, row.dek_enc, row.workspace_id, row.id)
    public: dict[str, Any] = {}
    secrets_set: list[str] = []
    for f in ct.fields if ct else []:
        if f.key not in data:
            continue
        if f.kind in ("secret", "secret_text"):
            secrets_set.append(f.key)
        else:
            public[f.key] = data[f.key]
    d = CredentialDetail.model_validate(row)
    d.public, d.secrets_set = public, secrets_set
    return d


async def get_row(db: AsyncSession, workspace_id: uuid.UUID, cid: uuid.UUID) -> Credential:
    row = await db.scalar(
        select(Credential).where(Credential.id == cid, Credential.workspace_id == workspace_id)
    )
    if row is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Credential not found")
    return row


def new_row(
    workspace_id: uuid.UUID, user_id: uuid.UUID, name: str, ct: CredentialType, data: dict
) -> Credential:
    row = Credential(workspace_id=workspace_id, name=name, type=ct.type, created_by=user_id)
    row.id = uuid7()  # set now: the id is bound into the ciphertext
    row.data_enc, row.dek_enc = crypto.seal(data, workspace_id, row.id)
    row.key_version = crypto.KEY_VERSION
    return row
