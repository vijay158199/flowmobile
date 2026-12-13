import json
import re
import uuid
from pathlib import Path

import pytest

from engine.credentials import CREDENTIAL_TYPES
from engine.nodes.registry import REGISTRY, default_parameters, registry_payload
from engine.nodes.validate import validate_node

CASES = json.loads((Path(__file__).parent / "fixtures" / "param_cases.json").read_text())


def test_registry_has_all_41_nodes_in_six_categories():
    assert len(REGISTRY) == 41
    assert {s.category for s in REGISTRY.values()} == {
        "trigger",
        "ai",
        "data",
        "logic",
        "integration",
        "output",
    }
    assert all(not s.inputs for s in REGISTRY.values() if s.category == "trigger")


@pytest.mark.parametrize("spec", REGISTRY.values(), ids=lambda s: s.type)
def test_defaults_are_well_formed(spec):
    """A new node only ever lacks required values; its defaults never break a rule."""
    issues = validate_node(spec, default_parameters(spec), {})
    assert all(i.message in ("Required", "Choose a credential") for i in issues), issues


@pytest.mark.parametrize("spec", REGISTRY.values(), ids=lambda s: s.type)
def test_every_node_can_be_fully_configured(spec):
    """Fill every visible required field with a valid value: no issues remain."""
    params = default_parameters(spec)
    sample = {
        "string": "x",
        "text": "x",
        "code": "x",
        "json": {"a": 1},
        "list": ["x"],
        "keyvalue": [{"key": "k", "value": "v"}],
    }
    for p in spec.parameters:
        if p.required and p.key not in params:
            if p.kind == "collection":
                params[p.key] = [
                    {f.key: f.default if f.default is not None else _valid(f) for f in p.fields}
                ]
            else:
                params[p.key] = _valid(p) if p.pattern else sample.get(p.kind, "x")
    creds = {s.key: str(uuid.uuid4()) for s in spec.credentials}
    assert validate_node(spec, params, creds) == []


def _valid(p):
    return {
        "binaryProperty": "file",
        "cron": "0 9 * * 1-5",
        "fileName": "out.xlsx",
        "url": "https://example.com",
        "baseUrl": "https://example.com",
        "spreadsheetId": "1AbCdEfGhIjKlMnOpQrStUvWxYz",
        "table": "public.orders",
        "agentId": str(uuid.uuid4()),
    }.get(p.key, "x")


@pytest.mark.parametrize("case", CASES, ids=lambda c: c["name"])
def test_shared_validation_cases(case):
    issues = validate_node(REGISTRY[case["type"]], case["parameters"], case["credentials"])
    assert [i.as_dict() for i in issues] == case["issues"]


def test_payload_is_stable_and_versioned():
    p = registry_payload()
    assert len(p["version"]) == 16
    assert [n["type"] for n in p["nodes"]] == list(REGISTRY)
    assert {c["type"] for c in p["credentialTypes"]} == {c.type for c in CREDENTIAL_TYPES}
    # camelCase on the wire
    assert "typeVersion" in p["nodes"][0] and "showIf" in json.dumps(p)


def test_no_secrets_in_parameters():
    """Secrets belong in credentials; no parameter may look like one."""
    for spec in REGISTRY.values():
        for p in spec.parameters:
            assert not re.search(
                r"password|secret|apikey|accesstoken|bottoken|^token$", p.key.lower()
            ), (spec.type, p.key)
