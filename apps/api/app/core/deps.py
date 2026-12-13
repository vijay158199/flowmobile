"""Request dependencies: the current user, resolved from a Bearer access token."""

import uuid
from dataclasses import dataclass

import jwt
from fastapi import Depends, Header, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import decode_access_token
from app.db.models import User
from app.db.session import get_db
from app.services import auth as auth_service

_bearer = HTTPBearer(auto_error=False)

_UNAUTHORIZED = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Not signed in",
    headers={"WWW-Authenticate": "Bearer"},
)


async def current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(_bearer),
    db: AsyncSession = Depends(get_db),
) -> User:
    if creds is None:
        raise _UNAUTHORIZED
    try:
        claims = decode_access_token(creds.credentials)
        user_id = uuid.UUID(claims["sub"])
        session_id = uuid.UUID(claims["sid"])
    except (jwt.PyJWTError, ValueError, KeyError) as e:
        raise _UNAUTHORIZED from e
    # Checking the session makes sign-out effective immediately, not after token expiry.
    if not await auth_service.session_is_active(db, session_id):
        raise _UNAUTHORIZED
    user = await auth_service.load_user(db, user_id)
    if user is None or not user.is_active:
        raise _UNAUTHORIZED
    return user


@dataclass
class WorkspaceContext:
    user: User
    workspace_id: uuid.UUID
    role: str

    def require(self, *roles: str) -> None:
        if self.role not in roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN, detail="You don't have permission to do that"
            )


async def current_workspace(
    user: User = Depends(current_user),
    x_workspace_id: uuid.UUID | None = Header(default=None),
) -> WorkspaceContext:
    """The workspace a request acts on: the X-Workspace-Id header, or the user's first one.
    Membership is always checked, so a user can never reach another workspace's rows."""
    memberships = sorted(user.memberships, key=lambda m: m.created_at)
    if not memberships:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="No workspace")
    if x_workspace_id is None:
        m = memberships[0]
    else:
        m = next((m for m in memberships if m.workspace_id == x_workspace_id), None)
        if m is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Workspace not found")
    return WorkspaceContext(user=user, workspace_id=m.workspace_id, role=m.role)


WRITE_ROLES = ("owner", "editor")
