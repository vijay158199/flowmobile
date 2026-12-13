"""Credentials (write-only secrets) and the node/credential type registry."""

import uuid

from engine.nodes.registry import registry_payload
from fastapi import APIRouter, Depends, Query, Request, Response, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core import crypto
from app.core.deps import WRITE_ROLES, WorkspaceContext, current_user, current_workspace
from app.core.rate_limit import client_ip
from app.db.models import Credential, User
from app.db.session import get_db
from app.schemas.credentials import CredentialDetail, CredentialIn, CredentialPatch
from app.schemas.resources import CredentialOut, Page
from app.services import audit
from app.services import credentials as svc

router = APIRouter(tags=["credentials"])


@router.get("/node-types")
async def node_types(response: Response, _: User = Depends(current_user)) -> dict:
    """Every node type with its parameter schema, and every credential type with its fields.
    The app bundles a copy for offline use and refreshes it when `version` differs."""
    payload = registry_payload()
    response.headers["ETag"] = f'"{payload["version"]}"'
    response.headers["Cache-Control"] = "private, max-age=300"
    return payload


@router.get("/credentials", response_model=Page[CredentialOut])
async def list_credentials(
    type: str | None = Query(default=None, max_length=64),  # noqa: A002
    limit: int = Query(default=50, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    ctx: WorkspaceContext = Depends(current_workspace),
    db: AsyncSession = Depends(get_db),
) -> Page[CredentialOut]:
    where = [Credential.workspace_id == ctx.workspace_id]
    if type:
        where.append(Credential.type.in_(type.split(",")))
    total = await db.scalar(select(func.count()).select_from(Credential).where(*where)) or 0
    rows = (
        await db.scalars(
            select(Credential).where(*where).order_by(Credential.name).limit(limit).offset(offset)
        )
    ).all()
    return Page(items=[CredentialOut.model_validate(r) for r in rows], total=total)


@router.post("/credentials", response_model=CredentialDetail, status_code=status.HTTP_201_CREATED)
async def create_credential(
    body: CredentialIn,
    request: Request,
    ctx: WorkspaceContext = Depends(current_workspace),
    db: AsyncSession = Depends(get_db),
) -> CredentialDetail:
    ctx.require(*WRITE_ROLES)
    ct = svc.get_type(body.type)
    if not ct.creatable:
        raise svc._bad(ct.unavailable_reason or "This credential type can't be created yet")
    row = svc.new_row(ctx.workspace_id, ctx.user.id, body.name, ct, svc.clean_data(ct, body.data))
    db.add(row)
    audit.record(
        db,
        "credential.create",
        actor_id=ctx.user.id,
        workspace_id=ctx.workspace_id,
        target_type="credential",
        target_id=str(row.id),
        ip=client_ip(request),
        meta={"type": ct.type},
    )
    await db.commit()
    await db.refresh(row)
    return svc.detail(row)


@router.get("/credentials/{credential_id}", response_model=CredentialDetail)
async def get_credential(
    credential_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(current_workspace),
    db: AsyncSession = Depends(get_db),
) -> CredentialDetail:
    return svc.detail(await svc.get_row(db, ctx.workspace_id, credential_id))


@router.patch("/credentials/{credential_id}", response_model=CredentialDetail)
async def update_credential(
    credential_id: uuid.UUID,
    body: CredentialPatch,
    request: Request,
    ctx: WorkspaceContext = Depends(current_workspace),
    db: AsyncSession = Depends(get_db),
) -> CredentialDetail:
    ctx.require(*WRITE_ROLES)
    row = await svc.get_row(db, ctx.workspace_id, credential_id)
    if body.name is not None:
        row.name = body.name.strip() or row.name
    if body.data is not None:
        ct = svc.get_type(row.type)
        current = crypto.open_sealed(row.data_enc, row.dek_enc, row.workspace_id, row.id)
        merged = svc.clean_data(ct, body.data, existing=current)
        row.data_enc, row.dek_enc = crypto.seal(merged, row.workspace_id, row.id)
    audit.record(
        db,
        "credential.update",
        actor_id=ctx.user.id,
        workspace_id=ctx.workspace_id,
        target_type="credential",
        target_id=str(row.id),
        ip=client_ip(request),
        meta={"fields": sorted(body.data or {}), "renamed": body.name is not None},
    )
    await db.commit()
    await db.refresh(row)
    return svc.detail(row)


@router.delete("/credentials/{credential_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_credential(
    credential_id: uuid.UUID,
    request: Request,
    ctx: WorkspaceContext = Depends(current_workspace),
    db: AsyncSession = Depends(get_db),
) -> Response:
    ctx.require(*WRITE_ROLES)
    row = await svc.get_row(db, ctx.workspace_id, credential_id)
    audit.record(
        db,
        "credential.delete",
        actor_id=ctx.user.id,
        workspace_id=ctx.workspace_id,
        target_type="credential",
        target_id=str(row.id),
        ip=client_ip(request),
        meta={"type": row.type},
    )
    await db.delete(row)
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
