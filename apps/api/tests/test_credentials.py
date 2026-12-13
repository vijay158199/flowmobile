import uuid

import pytest
from cryptography.exceptions import InvalidTag
from sqlalchemy import select, update

from app.core import crypto
from app.db.models import AuditLog, Credential, WorkspaceMember
from app.db.session import sessionmaker
from tests.test_resources import signup

OPENAI = {"name": "My OpenAI", "type": "openai_api", "data": {"apiKey": "sk-test-1234567890"}}


async def test_node_types_registry(client):
    h, _ = await signup(client, "a@example.com")
    r = await client.get("/api/node-types", headers=h)
    assert r.status_code == 200
    body = r.json()
    assert len(body["nodes"]) == 41 and r.headers["etag"] == f'"{body["version"]}"'
    types = {n["type"]: n for n in body["nodes"]}
    assert types["logic.if"]["outputs"] == ["true", "false"]
    assert any(c["type"] == "openai_api" for c in body["credentialTypes"])
    assert (await client.get("/api/node-types")).status_code == 401


async def test_secret_is_encrypted_and_never_returned(client):
    h, user = await signup(client, "a@example.com")
    r = await client.post("/api/credentials", json=OPENAI, headers=h)
    assert r.status_code == 201, r.text
    c = r.json()
    assert c["secrets_set"] == ["apiKey"] and c["public"] == {}
    assert "sk-test" not in r.text

    for resp in (
        await client.get(f"/api/credentials/{c['id']}", headers=h),
        await client.get("/api/credentials", headers=h),
    ):
        assert resp.status_code == 200 and "sk-test" not in resp.text

    async with sessionmaker()() as db:
        row = await db.get(Credential, uuid.UUID(c["id"]))
        assert b"sk-test" not in row.data_enc and b"sk-test" not in row.dek_enc
        # Only the worker path decrypts it.
        assert crypto.open_sealed(row.data_enc, row.dek_enc, row.workspace_id, row.id) == {
            "apiKey": "sk-test-1234567890"
        }
        # Bound to its row: the same blob under another id does not open.
        with pytest.raises(InvalidTag):
            crypto.open_sealed(row.data_enc, row.dek_enc, row.workspace_id, uuid.uuid4())
        actions = (await db.scalars(select(AuditLog.action))).all()
        assert "credential.create" in actions
        meta = (
            await db.scalars(select(AuditLog.meta).where(AuditLog.action == "credential.create"))
        ).one()
        assert "sk-test" not in str(meta)


async def test_validation_by_type(client):
    h, _ = await signup(client, "a@example.com")
    cases = [
        ({"name": "x", "type": "nope", "data": {}}, "Unknown credential type"),
        ({"name": "x", "type": "openai_api", "data": {}}, "API key is required"),
        (
            {"name": "x", "type": "openai_api", "data": {"apiKey": "k", "extra": 1}},
            "Unknown field: extra",
        ),
        (
            {"name": "x", "type": "openai_api", "data": {"apiKey": "k", "baseUrl": "ftp://x"}},
            "Use a full URL",
        ),
        (
            {"name": "x", "type": "telegram_bot", "data": {"botToken": "nope"}},
            "A bot token looks like",
        ),
        (
            {
                "name": "x",
                "type": "postgres",
                "data": {"host": "h", "port": 70000, "database": "d", "user": "u", "password": "p"},
            },
            "Port must be a number",
        ),
        ({"name": "x", "type": "google_oauth", "data": {}}, "Phase 10"),
        ({"name": "   ", "type": "openai_api", "data": {"apiKey": "k"}}, "blank"),
    ]
    for body, msg in cases:
        r = await client.post("/api/credentials", json=body, headers=h)
        assert r.status_code == 422, body
        assert msg in str(r.json()["detail"]), (msg, r.json())


async def test_update_keeps_unsent_secrets_and_shows_public_fields(client):
    h, _ = await signup(client, "a@example.com")
    pg = {
        "host": "db.example.com",
        "port": "5432",
        "database": "app",
        "user": "bot",
        "password": "s3cret",
    }
    c = (
        await client.post(
            "/api/credentials", json={"name": "DB", "type": "postgres", "data": pg}, headers=h
        )
    ).json()
    assert c["public"] == {
        "host": "db.example.com",
        "port": 5432,
        "database": "app",
        "user": "bot",
        "sslMode": "require",
    }
    assert c["secrets_set"] == ["password"]

    r = await client.patch(
        f"/api/credentials/{c['id']}", json={"name": "Prod DB", "data": {"host": "db2"}}, headers=h
    )
    assert (
        r.status_code == 200
        and r.json()["name"] == "Prod DB"
        and r.json()["public"]["host"] == "db2"
    )
    async with sessionmaker()() as db:
        row = await db.get(Credential, uuid.UUID(c["id"]))
        data = crypto.open_sealed(row.data_enc, row.dek_enc, row.workspace_id, row.id)
    assert data["password"] == "s3cret" and data["host"] == "db2" and data["database"] == "app"


async def test_list_filter_isolation_permissions_and_delete(client):
    h, user = await signup(client, "a@example.com")
    h2, _ = await signup(client, "b@example.com")
    a = (await client.post("/api/credentials", json=OPENAI, headers=h)).json()
    await client.post(
        "/api/credentials",
        json={"name": "Bot", "type": "telegram_bot", "data": {"botToken": "123456:" + "A" * 35}},
        headers=h,
    )
    r = await client.get("/api/credentials?type=openai_api,gemini_api", headers=h)
    assert [x["name"] for x in r.json()["items"]] == ["My OpenAI"]
    assert (await client.get("/api/credentials", headers=h)).json()["total"] == 2

    # Another workspace sees nothing and can't touch it.
    assert (await client.get("/api/credentials", headers=h2)).json()["total"] == 0
    assert (await client.get(f"/api/credentials/{a['id']}", headers=h2)).status_code == 404
    assert (await client.delete(f"/api/credentials/{a['id']}", headers=h2)).status_code == 404

    # Viewers can list but not write.
    async with sessionmaker()() as db:
        await db.execute(
            update(WorkspaceMember)
            .where(WorkspaceMember.user_id == uuid.UUID(user["id"]))
            .values(role="viewer")
        )
        await db.commit()
    assert (await client.post("/api/credentials", json=OPENAI, headers=h)).status_code == 403
    assert (await client.delete(f"/api/credentials/{a['id']}", headers=h)).status_code == 403
    async with sessionmaker()() as db:
        await db.execute(
            update(WorkspaceMember)
            .where(WorkspaceMember.user_id == uuid.UUID(user["id"]))
            .values(role="owner")
        )
        await db.commit()
    assert (await client.delete(f"/api/credentials/{a['id']}", headers=h)).status_code == 204
    assert (await client.get(f"/api/credentials/{a['id']}", headers=h)).status_code == 404
