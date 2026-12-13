from sqlalchemy import select

from app.db.models import AuditLog
from app.db.session import sessionmaker

PW = "correct-horse-42"


async def register(client, email="vijay@example.com", password=PW, name="Vijay"):
    return await client.post(
        "/api/auth/register", json={"email": email, "password": password, "display_name": name}
    )


async def test_register_creates_user_workspace_and_session(client):
    r = await register(client)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["access_token"] and body["expires_in"] == 900
    assert body["user"]["email"] == "vijay@example.com"
    assert body["user"]["workspaces"][0]["role"] == "owner"
    cookie = r.headers["set-cookie"]
    assert "fm_refresh=" in cookie and "HttpOnly" in cookie and "Path=/api/auth" in cookie
    assert "SameSite=lax" in cookie
    # The refresh token never appears in the JSON body.
    assert "refresh" not in r.text.replace("fm_refresh", "")


async def test_register_rejects_duplicate_email_case_insensitive(client):
    await register(client)
    r = await register(client, email="VIJAY@example.com")
    assert r.status_code == 409


async def test_register_validates_input(client):
    assert (await register(client, password="short")).status_code == 422
    assert (await register(client, password="onlyletterspassword")).status_code == 422
    assert (await register(client, email="not-an-email")).status_code == 422
    assert (await register(client, name="   ")).status_code == 422


async def test_password_is_hashed_with_argon2id(client):
    await register(client)
    from app.db.models import User

    async with sessionmaker()() as db:
        user = (await db.execute(select(User))).scalar_one()
    assert user.password_hash.startswith("$argon2id$")
    assert PW not in user.password_hash


async def test_login_and_me(client):
    await register(client)
    client.cookies.clear()
    r = await client.post("/api/auth/login", json={"email": "vijay@example.com", "password": PW})
    assert r.status_code == 200
    token = r.json()["access_token"]
    me = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["display_name"] == "Vijay"


async def test_login_wrong_password_is_generic_and_audited(client):
    await register(client)
    r1 = await client.post(
        "/api/auth/login", json={"email": "vijay@example.com", "password": "wrong-pass-1"}
    )
    r2 = await client.post(
        "/api/auth/login", json={"email": "nobody@example.com", "password": "wrong-pass-1"}
    )
    assert r1.status_code == r2.status_code == 401
    assert r1.json() == r2.json()
    async with sessionmaker()() as db:
        actions = (await db.execute(select(AuditLog.action))).scalars().all()
    assert actions.count("user.login_failed") == 2


async def test_me_requires_valid_token(client):
    assert (await client.get("/api/auth/me")).status_code == 401
    bad = await client.get("/api/auth/me", headers={"Authorization": "Bearer nope"})
    assert bad.status_code == 401


async def test_refresh_rotates_token(client):
    await register(client)
    old_cookie = client.cookies.get("fm_refresh")
    r = await client.post("/api/auth/refresh")
    assert r.status_code == 200
    new_cookie = client.cookies.get("fm_refresh")
    assert new_cookie and new_cookie != old_cookie
    me = await client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {r.json()['access_token']}"}
    )
    assert me.status_code == 200


async def test_reusing_rotated_refresh_token_revokes_session(client):
    from datetime import timedelta

    from sqlalchemy import update

    from app.db.models import Session

    await register(client)
    stolen = client.cookies.get("fm_refresh")
    ok = await client.post("/api/auth/refresh")
    assert ok.status_code == 200
    access = ok.json()["access_token"]
    # Move the rotation outside the grace window, then the attacker replays the old token.
    async with sessionmaker()() as db:
        await db.execute(
            update(Session).values(last_used_at=Session.last_used_at - timedelta(minutes=5))
        )
        await db.commit()
    client.cookies.clear()
    client.cookies.set("fm_refresh", stolen, path="/api/auth")
    replay = await client.post("/api/auth/refresh")
    assert replay.status_code == 401
    # The legitimate session is now revoked too, including its access token.
    me = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {access}"})
    assert me.status_code == 401
    async with sessionmaker()() as db:
        actions = (await db.execute(select(AuditLog.action))).scalars().all()
    assert "session.reuse_detected" in actions


async def test_rotated_token_reused_within_grace_window_is_a_race_not_theft(client):
    await register(client)
    old = client.cookies.get("fm_refresh")
    assert (await client.post("/api/auth/refresh")).status_code == 200
    # A second tab (or an aborted request) presents the previous token a moment later.
    client.cookies.clear()
    client.cookies.set("fm_refresh", old, path="/api/auth")
    again = await client.post("/api/auth/refresh")
    assert again.status_code == 200
    me = await client.get(
        "/api/auth/me", headers={"Authorization": f"Bearer {again.json()['access_token']}"}
    )
    assert me.status_code == 200


async def test_logout_revokes_session_immediately(client):
    r = await register(client)
    access = r.json()["access_token"]
    out = await client.post("/api/auth/logout")
    assert out.status_code == 204
    me = await client.get("/api/auth/me", headers={"Authorization": f"Bearer {access}"})
    assert me.status_code == 401
    assert (await client.post("/api/auth/refresh")).status_code == 401


async def test_refresh_without_cookie(client):
    assert (await client.post("/api/auth/refresh")).status_code == 401


async def test_login_rate_limited(client, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "auth_rate_limit", 3)
    codes = []
    for _ in range(5):
        r = await client.post(
            "/api/auth/login", json={"email": "x@example.com", "password": "whatever-1"}
        )
        codes.append(r.status_code)
    assert codes[:3] == [401, 401, 401]
    assert codes[3:] == [429, 429]
    assert "retry-after" in r.headers


async def test_refresh_has_its_own_looser_limit(client, monkeypatch):
    from app.core.config import get_settings

    monkeypatch.setattr(get_settings(), "auth_rate_limit", 1)
    monkeypatch.setattr(get_settings(), "refresh_rate_limit", 5)
    await register(client)  # uses the 1-per-window register bucket
    codes = [(await client.post("/api/auth/refresh")).status_code for _ in range(6)]
    assert codes == [200] * 5 + [429]
