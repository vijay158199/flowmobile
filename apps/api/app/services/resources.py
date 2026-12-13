"""Workspace-scoped queries. Every function takes the workspace id; nothing here crosses it."""

import uuid
from datetime import UTC, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import Agent, Credential, Execution, Template, Workflow
from app.schemas.resources import ExecutionOut, WorkflowOut


def workflow_out(w: Workflow) -> WorkflowOut:
    nodes = w.draft.get("nodes") if isinstance(w.draft, dict) else None
    out = WorkflowOut.model_validate(w)
    out.node_count = len(nodes) if isinstance(nodes, list) else 0
    return out


def _live_workflows(workspace_id: uuid.UUID):
    return select(Workflow).where(
        Workflow.workspace_id == workspace_id, Workflow.deleted_at.is_(None)
    )


async def list_workflows(
    db: AsyncSession, workspace_id: uuid.UUID, q: str | None, limit: int, offset: int
) -> tuple[list[WorkflowOut], int]:
    stmt = _live_workflows(workspace_id)
    if q:
        stmt = stmt.where(Workflow.name.ilike(f"%{q.replace('%', r'\%').replace('_', r'\_')}%"))
    total = await db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = (
        await db.execute(stmt.order_by(Workflow.updated_at.desc()).limit(limit).offset(offset))
    ).scalars()
    return [workflow_out(w) for w in rows], total


async def get_workflow(
    db: AsyncSession, workspace_id: uuid.UUID, workflow_id: uuid.UUID
) -> Workflow | None:
    return (
        await db.execute(_live_workflows(workspace_id).where(Workflow.id == workflow_id))
    ).scalar_one_or_none()


def empty_definition(name: str) -> dict:
    return {"schemaVersion": "1", "name": name, "settings": {}, "nodes": [], "edges": [], "ui": {}}


async def list_executions(
    db: AsyncSession, workspace_id: uuid.UUID, status: str | None, limit: int, offset: int
) -> tuple[list[ExecutionOut], int]:
    stmt = (
        select(Execution, Workflow.name)
        .join(Workflow, Workflow.id == Execution.workflow_id)
        .where(Execution.workspace_id == workspace_id)
    )
    if status:
        stmt = stmt.where(Execution.status == status)
    total = await db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = await db.execute(stmt.order_by(Execution.created_at.desc()).limit(limit).offset(offset))
    return [
        ExecutionOut(
            id=e.id,
            workflow_id=e.workflow_id,
            workflow_name=name,
            mode=e.mode,
            status=e.status,
            created_at=e.created_at,
            started_at=e.started_at,
            finished_at=e.finished_at,
        )
        for e, name in rows
    ], total


async def list_simple(db: AsyncSession, model, workspace_id: uuid.UUID, limit: int, offset: int):
    stmt = select(model).where(model.workspace_id == workspace_id)
    total = await db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = (
        (await db.execute(stmt.order_by(model.created_at.desc()).limit(limit).offset(offset)))
        .scalars()
        .all()
    )
    return rows, total


async def list_templates(db: AsyncSession) -> list[Template]:
    return list((await db.execute(select(Template).order_by(Template.name))).scalars().all())


async def dashboard(db: AsyncSession, workspace_id: uuid.UUID) -> dict:
    since = datetime.now(UTC) - timedelta(days=7)
    wf = _live_workflows(workspace_id).subquery()
    workflows = await db.scalar(select(func.count()).select_from(wf)) or 0
    active = await db.scalar(select(func.count()).select_from(wf).where(wf.c.is_active)) or 0
    creds = (
        await db.scalar(select(func.count()).where(Credential.workspace_id == workspace_id)) or 0
    )
    agents = await db.scalar(select(func.count()).where(Agent.workspace_id == workspace_id)) or 0
    by_status = dict(
        (
            await db.execute(
                select(Execution.status, func.count())
                .where(Execution.workspace_id == workspace_id, Execution.created_at >= since)
                .group_by(Execution.status)
            )
        ).all()
    )
    recent_wf, _ = await list_workflows(db, workspace_id, None, 5, 0)
    recent_ex, _ = await list_executions(db, workspace_id, None, 5, 0)
    return {
        "workflows": workflows,
        "active_workflows": active,
        "credentials": creds,
        "agents": agents,
        "executions_7d": sum(by_status.values()),
        "executions_by_status_7d": by_status,
        "recent_workflows": recent_wf,
        "recent_executions": recent_ex,
    }
