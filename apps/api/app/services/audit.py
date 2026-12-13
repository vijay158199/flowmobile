import uuid

from sqlalchemy.ext.asyncio import AsyncSession

from app.db.models import AuditLog


def record(
    db: AsyncSession,
    action: str,
    *,
    actor_id: uuid.UUID | None = None,
    workspace_id: uuid.UUID | None = None,
    target_type: str | None = None,
    target_id: str | None = None,
    ip: str | None = None,
    meta: dict | None = None,
) -> None:
    """Queue an audit row on the caller's transaction (committed with the action it describes)."""
    db.add(
        AuditLog(
            action=action,
            actor_id=actor_id,
            workspace_id=workspace_id,
            target_type=target_type,
            target_id=target_id,
            ip=ip if ip and ip != "unknown" else None,
            meta=meta or {},
        )
    )
