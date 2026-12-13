import uuid

from tests.test_resources import signup


def node(id_, type_="trigger.manual", name=None):
    return {"id": id_, "type": type_, "name": name or id_}


def draft(nodes=(), edges=(), **extra):
    return {
        "schemaVersion": "1",
        "nodes": list(nodes),
        "edges": list(edges),
        "ui": {"viewport": {"x": 0, "y": 0, "zoom": 1}, "positions": {}},
        **extra,
    }


async def new_wf(client, h, **body):
    r = await client.post("/api/workflows", json={"name": "Flow", **body}, headers=h)
    assert r.status_code in (200, 201), r.text
    return r.json()


async def test_save_and_load_draft_with_revisions(client):
    h, _ = await signup(client, "a@example.com")
    wf = await new_wf(client, h)
    d0 = (await client.get(f"/api/workflows/{wf['id']}/draft", headers=h)).json()
    assert d0["draft_rev"] == 0 and d0["draft"]["nodes"] == []

    body = draft(
        [node("n1"), node("n2", "logic.if", "Check")],
        [{"id": "e1", "source": "n1", "target": "n2"}],
        ui={
            "viewport": {"x": 10, "y": 5, "zoom": 1.5},
            "positions": {"n1": [0, 0], "n2": [240, 0]},
        },
    )
    r = await client.put(
        f"/api/workflows/{wf['id']}/draft", json={"draft": body, "base_rev": 0}, headers=h
    )
    assert r.status_code == 200, r.text
    saved = r.json()
    assert saved["draft_rev"] == 1
    assert saved["draft"]["edges"][0]["sourceHandle"] == "main"  # defaults filled in
    assert saved["draft"]["name"] == "Flow"
    assert saved["draft"]["ui"]["positions"]["n2"] == [240, 0]

    listed = (await client.get("/api/workflows", headers=h)).json()["items"][0]
    assert listed["node_count"] == 2


async def test_stale_save_gets_conflict_with_server_copy(client):
    h, _ = await signup(client, "a@example.com")
    wf = await new_wf(client, h)
    url = f"/api/workflows/{wf['id']}/draft"
    assert (
        await client.put(url, json={"draft": draft([node("a")]), "base_rev": 0}, headers=h)
    ).status_code == 200
    # A second device still thinks rev 0 is current.
    r = await client.put(url, json={"draft": draft([node("b")]), "base_rev": 0}, headers=h)
    assert r.status_code == 409
    assert r.json()["server_rev"] == 1
    assert r.json()["server_draft"]["nodes"][0]["id"] == "a"
    # The user chooses to keep their copy.
    r = await client.put(
        url, json={"draft": draft([node("b")]), "base_rev": 0, "force": True}, headers=h
    )
    assert r.status_code == 200 and r.json()["draft_rev"] == 2


async def test_invalid_graphs_are_rejected_with_a_reason(client):
    h, _ = await signup(client, "a@example.com")
    wf = await new_wf(client, h)
    url = f"/api/workflows/{wf['id']}/draft"
    cases = [
        (draft([node("a"), node("a", name="other")]), "unique"),
        (draft([node("a"), node("b", name="A")]), "names must be unique"),
        (draft([node("a")], [{"id": "e", "source": "a", "target": "zzz"}]), "doesn't exist"),
        (draft([node("a")], [{"id": "e", "source": "a", "target": "a"}]), "itself"),
        (draft([node("a", "NotAType")]), "type"),
        (draft([node("bad id!")]), "id"),
        ({"schemaVersion": "2"}, "schemaVersion"),
        (draft([{**node("a"), "evil": True}]), "evil"),
    ]
    for body, needle in cases:
        r = await client.put(url, json={"draft": body, "base_rev": 0}, headers=h)
        assert r.status_code == 422, (needle, r.text)
        assert needle.lower() in r.json()["detail"].lower(), (needle, r.json())


async def test_oversized_draft_is_rejected(client):
    h, _ = await signup(client, "a@example.com")
    wf = await new_wf(client, h)
    huge = draft([{**node("a"), "notes": "x"}], settings={"blob": "x" * 1_100_000})
    r = await client.put(
        f"/api/workflows/{wf['id']}/draft", json={"draft": huge, "base_rev": 0}, headers=h
    )
    assert r.status_code == 413


async def test_other_workspace_cannot_read_or_write_draft(client):
    ha, _ = await signup(client, "a@example.com")
    hb, _ = await signup(client, "b@example.com")
    wf = await new_wf(client, ha)
    url = f"/api/workflows/{wf['id']}/draft"
    assert (await client.get(url, headers=hb)).status_code == 404
    r = await client.put(url, json={"draft": draft(), "base_rev": 0, "force": True}, headers=hb)
    assert r.status_code == 404


async def test_offline_create_with_client_id_is_idempotent(client):
    h, _ = await signup(client, "a@example.com")
    wid = str(uuid.uuid4())
    first = await client.post("/api/workflows", json={"id": wid, "name": "Offline"}, headers=h)
    again = await client.post("/api/workflows", json={"id": wid, "name": "Offline"}, headers=h)
    assert first.status_code == 201 and again.status_code == 200
    assert first.json()["id"] == again.json()["id"] == wid
    assert (await client.get("/api/workflows", headers=h)).json()["total"] == 1

    hb, _ = await signup(client, "b@example.com")
    stolen = await client.post("/api/workflows", json={"id": wid, "name": "x"}, headers=hb)
    assert stolen.status_code == 409
