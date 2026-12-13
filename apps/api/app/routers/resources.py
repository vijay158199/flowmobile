"""Workspace resources for the Phase 2 screens. Lists are read-only except workflows, which can be
created, renamed and deleted here; editing the graph arrives with the canvas in Phase 3."""

import json
import uuid
from datetime import UTC, datetime

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from fastapi.responses import JSONResponse
from pydantic import ValidationError
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.deps import WRITE_ROLES, WorkspaceContext, current_workspace
from app.db.models import Agent, Credential, Workflow
from app.db.models.execution import EXECUTION_STATUSES
from app.db.session import get_db
from app.schemas.resources import (
    AgentOut,
    CredentialOut,
    DashboardOut,
    DraftIn,
    DraftOut,
    ExecutionOut,
    Page,
    TemplateOut,
    WorkflowCreate,
    WorkflowOut,
    WorkflowUpdate,
)
from app.schemas.workflow_def import MAX_DRAFT_BYTES, WorkflowDefinition
from app.services import audit
from app.services import resources as svc

router = APIRouter(tags=["workspace"])

Limit = Query(default=50, ge=1, le=200)
Offset = Query(default=0, ge=0)


@router.get("/dashboard", response_model=DashboardOut)
async def dashboard(
    ctx: WorkspaceContext = Depends(current_workspace), db: AsyncSession = Depends(get_db)
) -> dict:
    return await svc.dashboard(db, ctx.workspace_id)


@router.get("/workflows", response_model=Page[WorkflowOut])
async def list_workflows(
    q: str | None = Query(default=None, max_length=200),
    limit: int = Limit,
    offset: int = Offset,
    ctx: WorkspaceContext = Depends(current_workspace),
    db: AsyncSession = Depends(get_db),
) -> Page[WorkflowOut]:
    items, total = await svc.list_workflows(db, ctx.workspace_id, q, limit, offset)
    return Page(items=items, total=total)


@router.post("/workflows", response_model=WorkflowOut, status_code=status.HTTP_201_CREATED)
async def create_workflow(
    body: WorkflowCreate,
    response: Response,
    ctx: WorkspaceContext = Depends(current_workspace),
    db: AsyncSession = Depends(get_db),
) -> WorkflowOut:
    ctx.require(*WRITE_ROLES)
    if body.id is not None:
        existing = await db.get(Workflow, body.id)
        if existing is not None:
            # Idempotent retry of an offline create: same workspace returns the existing row.
            if existing.workspace_id != ctx.workspace_id or existing.deleted_at is not None:
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT, detail="That workflow id is already taken"
                )
            response.status_code = status.HTTP_200_OK
            return svc.workflow_out(existing)
    wf = Workflow(
        workspace_id=ctx.workspace_id,
        name=body.name,
        description=body.description,
        draft=svc.empty_definition(body.name),
        created_by=ctx.user.id,
    )
    if body.id is not None:
        wf.id = body.id
    db.add(wf)
    await db.flush()
    audit.record(
        db,
        "workflow.create",
        actor_id=ctx.user.id,
        workspace_id=ctx.workspace_id,
        target_type="workflow",
        target_id=str(wf.id),
    )
    await db.commit()
    await db.refresh(wf)
    return svc.workflow_out(wf)


async def _get_or_404(db: AsyncSession, ctx: WorkspaceContext, workflow_id: uuid.UUID) -> Workflow:
    wf = await svc.get_workflow(db, ctx.workspace_id, workflow_id)
    if wf is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workflow not found")
    return wf


@router.get("/workflows/{workflow_id}", response_model=WorkflowOut)
async def get_workflow(
    workflow_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(current_workspace),
    db: AsyncSession = Depends(get_db),
) -> WorkflowOut:
    return svc.workflow_out(await _get_or_404(db, ctx, workflow_id))


@router.get("/workflows/{workflow_id}/draft", response_model=DraftOut)
async def get_draft(
    workflow_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(current_workspace),
    db: AsyncSession = Depends(get_db),
) -> DraftOut:
    wf = await _get_or_404(db, ctx, workflow_id)
    return DraftOut(draft=wf.draft, draft_rev=wf.draft_rev, updated_at=wf.updated_at)


@router.put("/workflows/{workflow_id}/draft", response_model=DraftOut)
async def save_draft(
    workflow_id: uuid.UUID,
    body: DraftIn,
    ctx: WorkspaceContext = Depends(current_workspace),
    db: AsyncSession = Depends(get_db),
) -> DraftOut | JSONResponse:
    """Optimistic locking: the client sends the revision it edited from. If someone saved since,
    the server answers 409 with its copy so the client can choose, instead of silently losing
    either side's work."""
    ctx.require(*WRITE_ROLES)
    if len(json.dumps(body.draft)) > MAX_DRAFT_BYTES:
        raise HTTPException(status_code=413, detail="Workflow is too large to save")
    try:
        definition = WorkflowDefinition.model_validate(body.draft)
    except ValidationError as e:
        raise HTTPException(status_code=422, detail=_first_error(e)) from e
    result = await db.execute(
        select(Workflow)
        .where(
            Workflow.id == workflow_id,
            Workflow.workspace_id == ctx.workspace_id,
            Workflow.deleted_at.is_(None),
        )
        .with_for_update()
    )
    wf = result.scalar_one_or_none()
    if wf is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workflow not found")
    if wf.draft_rev != body.base_rev and not body.force:
        return JSONResponse(
            status_code=status.HTTP_409_CONFLICT,
            content={
                "detail": "This workflow was changed somewhere else",
                "server_rev": wf.draft_rev,
                "server_draft": wf.draft,
            },
        )
    data = definition.dump()
    data["name"] = wf.name  # the workflow's name is managed by rename, not by the canvas
    wf.draft = data
    wf.draft_rev = wf.draft_rev + 1
    await db.commit()
    await db.refresh(wf)
    return DraftOut(draft=wf.draft, draft_rev=wf.draft_rev, updated_at=wf.updated_at)


def _first_error(e: ValidationError) -> str:
    err = e.errors()[0]
    where = ".".join(str(p) for p in err["loc"])
    msg = err["msg"].removeprefix("Value error, ")
    return f"{msg} ({where})" if where else msg


@router.patch("/workflows/{workflow_id}", response_model=WorkflowOut)
async def update_workflow(
    workflow_id: uuid.UUID,
    body: WorkflowUpdate,
    ctx: WorkspaceContext = Depends(current_workspace),
    db: AsyncSession = Depends(get_db),
) -> WorkflowOut:
    ctx.require(*WRITE_ROLES)
    wf = await _get_or_404(db, ctx, workflow_id)
    if body.name is not None:
        wf.name = body.name
        wf.draft = {**wf.draft, "name": body.name}
    if body.description is not None:
        wf.description = body.description
    audit.record(
        db,
        "workflow.update",
        actor_id=ctx.user.id,
        workspace_id=ctx.workspace_id,
        target_type="workflow",
        target_id=str(wf.id),
    )
    await db.commit()
    await db.refresh(wf)
    return svc.workflow_out(wf)


@router.delete("/workflows/{workflow_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_workflow(
    workflow_id: uuid.UUID,
    ctx: WorkspaceContext = Depends(current_workspace),
    db: AsyncSession = Depends(get_db),
) -> Response:
    ctx.require(*WRITE_ROLES)
    wf = await _get_or_404(db, ctx, workflow_id)
    wf.deleted_at = datetime.now(UTC)  # soft delete: execution history keeps its reference
    wf.is_active = False
    audit.record(
        db,
        "workflow.delete",
        actor_id=ctx.user.id,
        workspace_id=ctx.workspace_id,
        target_type="workflow",
        target_id=str(wf.id),
    )
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/executions", response_model=Page[ExecutionOut])
async def list_executions(
    status_: str | None = Query(default=None, alias="status"),
    limit: int = Limit,
    offset: int = Offset,
    ctx: WorkspaceContext = Depends(current_workspace),
    db: AsyncSession = Depends(get_db),
) -> Page[ExecutionOut]:
    if status_ is not None and status_ not in EXECUTION_STATUSES:
        raise HTTPException(status_code=422, detail="Unknown status")
    items, total = await svc.list_executions(db, ctx.workspace_id, status_, limit, offset)
    return Page(items=items, total=total)


@router.get("/credentials", response_model=Page[CredentialOut])
async def list_credentials(
    limit: int = Limit,
    offset: int = Offset,
    ctx: WorkspaceContext = Depends(current_workspace),
    db: AsyncSession = Depends(get_db),
) -> Page[CredentialOut]:
    rows, total = await svc.list_simple(db, Credential, ctx.workspace_id, limit, offset)
    return Page(items=[CredentialOut.model_validate(r) for r in rows], total=total)


@router.get("/agents", response_model=Page[AgentOut])
async def list_agents(
    limit: int = Limit,
    offset: int = Offset,
    ctx: WorkspaceContext = Depends(current_workspace),
    db: AsyncSession = Depends(get_db),
) -> Page[AgentOut]:
    rows, total = await svc.list_simple(db, Agent, ctx.workspace_id, limit, offset)
    return Page(items=[AgentOut.model_validate(r) for r in rows], total=total)


@router.get("/templates", response_model=Page[TemplateOut])
async def list_templates(
    _: WorkspaceContext = Depends(current_workspace), db: AsyncSession = Depends(get_db)
) -> Page[TemplateOut]:
    rows = await svc.list_templates(db)
    return Page(items=[TemplateOut.model_validate(r) for r in rows], total=len(rows))
