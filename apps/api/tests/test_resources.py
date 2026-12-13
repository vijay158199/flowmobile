import hashlib
import uuid

from sqlalchemy import select, update

from app.db.models import Execution, WorkflowVersion, WorkspaceMember
from app.db.session import sessionmaker


async def signup(client, email):
    r = await client.post(
        "/api/auth/register",
        json={"email": email, "password": "correct-horse-42", "display_name": email.split("@")[0]},
    )
    assert r.status_code == 201
    client.cookies.clear()
    return {"Authorization": f"Bearer {r.json()['access_token']}"}, r.json()["user"]


async def test_workflow_crud(client):
    h, _ = await signup(client, "a@example.com")
    r = await client.post("/api/workflows", json={"name": "  Invoice flow "}, headers=h)
    assert r.status_code == 201
    wf = r.json()
    assert wf["name"] == "Invoice flow" and wf["node_count"] == 0 and wf["is_active"] is False

    r = await client.patch(f"/api/workflows/{wf['id']}", json={"name": "Invoices"}, headers=h)
    assert r.json()["name"] == "Invoices"

    lst = (await client.get("/api/workflows?q=invo", headers=h)).json()
    assert lst["total"] == 1 and lst["items"][0]["id"] == wf["id"]
    assert (await client.get("/api/workflows?q=zzz", headers=h)).json()["total"] == 0

    assert (await client.delete(f"/api/workflows/{wf['id']}", headers=h)).status_code == 204
    assert (await client.get(f"/api/workflows/{wf['id']}", headers=h)).status_code == 404
    assert (await client.get("/api/workflows", headers=h)).json()["total"] == 0


async def test_workflow_name_validation(client):
    h, _ = await signup(client, "a@example.com")
    assert (await client.post("/api/workflows", json={"name": "   "}, headers=h)).status_code == 422
    assert (
        await client.post("/api/workflows", json={"name": "x" * 201}, headers=h)
    ).status_code == 422


async def test_workspaces_are_isolated(client):
    ha, _ = await signup(client, "a@example.com")
    hb, _ = await signup(client, "b@example.com")
    wf = (await client.post("/api/workflows", json={"name": "Secret"}, headers=ha)).json()
    assert (await client.get("/api/workflows", headers=hb)).json()["total"] == 0
    assert (await client.get(f"/api/workflows/{wf['id']}", headers=hb)).status_code == 404
    r = await client.patch(f"/api/workflows/{wf['id']}", json={"name": "x"}, headers=hb)
    assert r.status_code == 404
    assert (await client.delete(f"/api/workflows/{wf['id']}", headers=hb)).status_code == 404


async def test_foreign_workspace_header_is_rejected(client):
    ha, _ = await signup(client, "a@example.com")
    _, ub = await signup(client, "b@example.com")
    other = ub["workspaces"][0]["id"]
    r = await client.get("/api/workflows", headers={**ha, "X-Workspace-Id": other})
    assert r.status_code == 404


async def test_viewer_cannot_write(client):
    h, user = await signup(client, "a@example.com")
    async with sessionmaker()() as db:
        await db.execute(update(WorkspaceMember).values(role="viewer"))
        await db.commit()
    r = await client.post("/api/workflows", json={"name": "Nope"}, headers=h)
    assert r.status_code == 403
    assert (await client.get("/api/workflows", headers=h)).status_code == 200


async def test_lists_require_auth(client):
    for path in (
        "/api/dashboard",
        "/api/workflows",
        "/api/executions",
        "/api/credentials",
        "/api/agents",
        "/api/templates",
    ):
        assert (await client.get(path)).status_code == 401, path


async def test_empty_lists(client):
    h, _ = await signup(client, "a@example.com")
    for path in ("/api/executions", "/api/credentials", "/api/agents", "/api/templates"):
        r = await client.get(path, headers=h)
        assert r.status_code == 200 and r.json() == {"items": [], "total": 0}, path


async def test_dashboard_counts_real_rows(client):
    h, user = await signup(client, "a@example.com")
    wf = (await client.post("/api/workflows", json={"name": "One"}, headers=h)).json()
    await client.post("/api/workflows", json={"name": "Two"}, headers=h)
    ws = uuid.UUID(user["workspaces"][0]["id"])
    async with sessionmaker()() as db:
        v = WorkflowVersion(
            workflow_id=uuid.UUID(wf["id"]),
            version=1,
            definition={},
            schema_version="1",
            checksum=hashlib.sha256(b"{}").hexdigest(),
        )
        db.add(v)
        await db.flush()
        for st in ("succeeded", "succeeded", "failed"):
            db.add(
                Execution(
                    workspace_id=ws,
                    workflow_id=v.workflow_id,
                    version_id=v.id,
                    mode="manual",
                    status=st,
                )
            )
        await db.commit()
    d = (await client.get("/api/dashboard", headers=h)).json()
    assert d["workflows"] == 2 and d["active_workflows"] == 0
    assert d["executions_7d"] == 3
    assert d["executions_by_status_7d"] == {"succeeded": 2, "failed": 1}
    assert len(d["recent_workflows"]) == 2
    assert d["recent_executions"][0]["workflow_name"] == "One"

    ex = (await client.get("/api/executions?status=failed", headers=h)).json()
    assert ex["total"] == 1
    assert (await client.get("/api/executions?status=bogus", headers=h)).status_code == 422


async def test_workflow_actions_are_audited(client):
    from app.db.models import AuditLog

    h, _ = await signup(client, "a@example.com")
    wf = (await client.post("/api/workflows", json={"name": "A"}, headers=h)).json()
    await client.delete(f"/api/workflows/{wf['id']}", headers=h)
    async with sessionmaker()() as db:
        actions = (await db.execute(select(AuditLog.action))).scalars().all()
    assert "workflow.create" in actions and "workflow.delete" in actions
