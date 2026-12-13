"""Account and session logic. Routers stay thin; all rules live here."""

import uuid
from dataclasses import dataclass
from datetime import UTC, datetime, timedelta

from sqlalchemy import select, update
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    hash_password,
    hash_token,
    new_refresh_token,
    verify_password,
)
from app.db.models import Session, User, Workspace, WorkspaceMember
from app.services import audit


class AuthError(Exception):
    def __init__(self, message: str, status_code: int = 401):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


@dataclass
class IssuedTokens:
    access_token: str
    expires_in: int
    refresh_token: str
    user: User


async def load_user(db: AsyncSession, user_id: uuid.UUID) -> User | None:
    res = await db.execute(
        select(User)
        .where(User.id == user_id)
        .options(selectinload(User.memberships).selectinload(WorkspaceMember.workspace))
    )
    return res.scalar_one_or_none()


async def _issue(
    db: AsyncSession, user: User, user_agent: str | None, ip: str | None
) -> IssuedTokens:
    s = get_settings()
    refresh = new_refresh_token()
    session = Session(
        user_id=user.id,
        refresh_hash=hash_token(refresh),
        user_agent=(user_agent or "")[:400] or None,
        ip=ip if ip and ip != "unknown" else None,
        expires_at=datetime.now(UTC) + timedelta(days=s.refresh_token_days),
    )
    db.add(session)
    await db.flush()
    access, expires_in = create_access_token(user.id, session.id)
    return IssuedTokens(access, expires_in, refresh, user)


async def register(
    db: AsyncSession,
    email: str,
    password: str,
    display_name: str,
    user_agent: str | None,
    ip: str | None,
) -> IssuedTokens:
    user = User(
        email=email.lower(), password_hash=hash_password(password), display_name=display_name
    )
    db.add(user)
    try:
        await db.flush()
    except IntegrityError as e:
        await db.rollback()
        raise AuthError("An account with this email already exists", 409) from e
    ws = Workspace(name=f"{display_name}'s workspace", owner_id=user.id)
    db.add(ws)
    await db.flush()
    db.add(WorkspaceMember(workspace_id=ws.id, user_id=user.id, role="owner"))
    audit.record(db, "user.register", actor_id=user.id, workspace_id=ws.id, ip=ip)
    tokens = await _issue(db, user, user_agent, ip)
    await db.commit()
    tokens.user = await load_user(db, user.id)  # type: ignore[assignment]
    return tokens


async def login(
    db: AsyncSession, email: str, password: str, user_agent: str | None, ip: str | None
) -> IssuedTokens:
    res = await db.execute(select(User).where(User.email == email.lower()))
    user = res.scalar_one_or_none()
    ok = verify_password(password, user.password_hash if user else None)
    if not user or not ok or not user.is_active:
        audit.record(
            db,
            "user.login_failed",
            actor_id=user.id if user else None,
            ip=ip,
            meta={"email_exists": user is not None},
        )
        await db.commit()
        raise AuthError("Email or password is incorrect")
    audit.record(db, "user.login", actor_id=user.id, ip=ip)
    tokens = await _issue(db, user, user_agent, ip)
    await db.commit()
    tokens.user = await load_user(db, user.id)  # type: ignore[assignment]
    return tokens


# A rotated token stays usable this long, so two tabs (or a reload that aborted the first request
# after the server rotated) don't look like token theft.
REUSE_GRACE = timedelta(seconds=30)


async def refresh(db: AsyncSession, refresh_token: str) -> IssuedTokens:
    """Rotate the refresh token. Presenting an already-rotated token outside the short grace
    window revokes that session (a stolen-token signal)."""
    h = hash_token(refresh_token)
    now = datetime.now(UTC)
    res = await db.execute(select(Session).where(Session.refresh_hash == h).with_for_update())
    session = res.scalar_one_or_none()
    if session is None:
        res = await db.execute(
            select(Session).where(Session.previous_refresh_hash == h).with_for_update()
        )
        session = res.scalar_one_or_none()
        if session is None:
            raise AuthError("Session expired. Please sign in again.")
        if now - session.last_used_at > REUSE_GRACE:
            if session.revoked_at is None:
                session.revoked_at = now
                audit.record(
                    db,
                    "session.reuse_detected",
                    actor_id=session.user_id,
                    target_type="session",
                    target_id=str(session.id),
                )
                await db.commit()
            raise AuthError("Session expired. Please sign in again.")
        # Within the grace window: treat as a benign race and rotate again below.
    if session.revoked_at is not None or session.expires_at <= now:
        raise AuthError("Session expired. Please sign in again.")
    user = await load_user(db, session.user_id)
    if user is None or not user.is_active:
        raise AuthError("Session expired. Please sign in again.")
    new_refresh = new_refresh_token()
    if session.refresh_hash == h:
        session.previous_refresh_hash = h
    session.refresh_hash = hash_token(new_refresh)
    session.last_used_at = now
    access, expires_in = create_access_token(user.id, session.id)
    await db.commit()
    return IssuedTokens(access, expires_in, new_refresh, user)


async def logout(db: AsyncSession, refresh_token: str | None, ip: str | None) -> None:
    if not refresh_token:
        return
    h = hash_token(refresh_token)
    res = await db.execute(
        update(Session)
        .where(Session.refresh_hash == h, Session.revoked_at.is_(None))
        .values(revoked_at=datetime.now(UTC))
        .returning(Session.user_id)
    )
    user_id = res.scalar_one_or_none()
    if user_id:
        audit.record(db, "user.logout", actor_id=user_id, ip=ip)
    await db.commit()


async def session_is_active(db: AsyncSession, session_id: uuid.UUID) -> bool:
    res = await db.execute(
        select(Session.id).where(
            Session.id == session_id,
            Session.revoked_at.is_(None),
            Session.expires_at > datetime.now(UTC),
        )
    )
    return res.scalar_one_or_none() is not None
