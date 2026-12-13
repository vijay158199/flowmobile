"""Auth endpoints. The access token is returned in JSON and kept in memory by the web app; the
refresh token lives only in an httpOnly cookie scoped to /api/auth, so page scripts never see it."""

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response, status
from fastapi.responses import JSONResponse
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.deps import current_user
from app.core.rate_limit import auth_rate_limit, client_ip
from app.db.models import User
from app.db.session import get_db
from app.schemas.auth import AuthOut, LoginIn, RegisterIn, UserOut, WorkspaceOut
from app.services import auth as auth_service
from app.services.auth import AuthError, IssuedTokens

router = APIRouter(prefix="/auth", tags=["auth"])

REFRESH_COOKIE = "fm_refresh"
COOKIE_PATH = "/api/auth"


def user_out(user: User) -> UserOut:
    return UserOut(
        id=user.id,
        email=user.email,
        display_name=user.display_name,
        workspaces=[
            WorkspaceOut(id=m.workspace.id, name=m.workspace.name, role=m.role)
            for m in user.memberships
        ],
    )


def _respond(response: Response, tokens: IssuedTokens) -> AuthOut:
    s = get_settings()
    response.set_cookie(
        REFRESH_COOKIE,
        tokens.refresh_token,
        max_age=s.refresh_token_days * 86400,
        httponly=True,
        secure=s.cookie_secure,
        samesite="lax",
        path=COOKIE_PATH,
    )
    response.headers["Cache-Control"] = "no-store"
    return AuthOut(
        access_token=tokens.access_token, expires_in=tokens.expires_in, user=user_out(tokens.user)
    )


def _raise(e: AuthError) -> None:
    raise HTTPException(status_code=e.status_code, detail=e.message) from e


@router.post(
    "/register",
    response_model=AuthOut,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(auth_rate_limit("register"))],
)
async def register(
    body: RegisterIn, request: Request, response: Response, db: AsyncSession = Depends(get_db)
) -> AuthOut:
    try:
        tokens = await auth_service.register(
            db,
            body.email,
            body.password,
            body.display_name,
            request.headers.get("user-agent"),
            client_ip(request),
        )
    except AuthError as e:
        _raise(e)
    return _respond(response, tokens)


@router.post("/login", response_model=AuthOut, dependencies=[Depends(auth_rate_limit("login"))])
async def login(
    body: LoginIn, request: Request, response: Response, db: AsyncSession = Depends(get_db)
) -> AuthOut:
    try:
        tokens = await auth_service.login(
            db, body.email, body.password, request.headers.get("user-agent"), client_ip(request)
        )
    except AuthError as e:
        _raise(e)
    return _respond(response, tokens)


@router.post(
    "/refresh",
    response_model=AuthOut,
    dependencies=[Depends(auth_rate_limit("refresh", "refresh_rate_limit"))],
)
async def refresh(
    response: Response,
    db: AsyncSession = Depends(get_db),
    fm_refresh: str | None = Cookie(default=None),
) -> AuthOut | JSONResponse:
    if not fm_refresh:
        return _unauthorized("Not signed in")
    try:
        tokens = await auth_service.refresh(db, fm_refresh)
    except AuthError as e:
        return _unauthorized(e.message)
    return _respond(response, tokens)


def _unauthorized(message: str) -> JSONResponse:
    """401 that also clears the refresh cookie, so the browser stops sending a dead token."""
    r = JSONResponse({"detail": message}, status_code=status.HTTP_401_UNAUTHORIZED)
    r.delete_cookie(REFRESH_COOKIE, path=COOKIE_PATH)
    return r


@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(
    request: Request,
    response: Response,
    db: AsyncSession = Depends(get_db),
    fm_refresh: str | None = Cookie(default=None),
) -> Response:
    await auth_service.logout(db, fm_refresh, client_ip(request))
    response.status_code = status.HTTP_204_NO_CONTENT
    response.delete_cookie(REFRESH_COOKIE, path=COOKIE_PATH)
    return response


@router.get("/me", response_model=UserOut)
async def me(user: User = Depends(current_user)) -> UserOut:
    return user_out(user)
