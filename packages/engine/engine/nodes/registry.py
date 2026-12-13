"""The node registry: every node type by its `type` string, plus the payload served to the app."""

from __future__ import annotations

import hashlib
import json
from functools import lru_cache
from typing import Any

from ..credentials import CREDENTIAL_TYPE_BY_ID, CREDENTIAL_TYPES
from .catalog import ALL
from .spec import NodeSpec, Param

REGISTRY: dict[str, NodeSpec] = {}
for _spec in ALL:
    if _spec.type in REGISTRY:
        raise RuntimeError(f"Duplicate node type {_spec.type}")
    REGISTRY[_spec.type] = _spec


def _check(spec: NodeSpec) -> None:
    """Catch spec mistakes at import time rather than in someone's form."""

    def walk(params: list[Param], where: str) -> None:
        keys = [p.key for p in params]
        if len(keys) != len(set(keys)):
            raise RuntimeError(f"{where}: duplicate parameter keys")
        for p in params:
            if p.show_if and p.show_if.field not in keys:
                raise RuntimeError(
                    f"{where}.{p.key}: show_if points at unknown field {p.show_if.field}"
                )
            if p.kind in ("select", "multiselect") and not p.options:
                raise RuntimeError(f"{where}.{p.key}: select without options")
            if p.kind == "collection":
                if not p.fields:
                    raise RuntimeError(f"{where}.{p.key}: collection without fields")
                walk(p.fields, f"{where}.{p.key}")

    walk(spec.parameters, spec.type)
    param_keys = {p.key for p in spec.parameters}
    for slot in spec.credentials:
        for t in slot.types:
            if t not in CREDENTIAL_TYPE_BY_ID:
                raise RuntimeError(f"{spec.type}: unknown credential type {t}")
        if slot.show_if and slot.show_if.field not in param_keys:
            raise RuntimeError(f"{spec.type}: credential slot {slot.key} show_if unknown field")


for _spec in ALL:
    _check(_spec)


def default_parameters(spec: NodeSpec) -> dict[str, Any]:
    return {p.key: p.default for p in spec.parameters if p.default is not None}


@lru_cache
def registry_payload() -> dict[str, Any]:
    """What GET /api/node-types returns. `version` changes whenever any definition changes."""
    body = {
        "nodes": [s.model_dump(mode="json", by_alias=True, exclude_none=True) for s in ALL],
        "credentialTypes": [
            c.model_dump(mode="json", by_alias=True, exclude_none=True) for c in CREDENTIAL_TYPES
        ],
    }
    digest = hashlib.sha256(
        json.dumps(body, sort_keys=True, separators=(",", ":")).encode()
    ).hexdigest()[:16]
    return {"version": digest, **body}
