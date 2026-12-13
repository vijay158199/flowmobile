"""Parameter validation for one node, against its NodeSpec.

apps/web/lib/nodes/validate.ts implements the same rules with the same messages, and both run the
shared cases in tests/fixtures/param_cases.json, so the editor's inline errors match the server.
Strings containing {{ expressions }} skip format checks: their value is only known at run time.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any

from .spec import CredentialSlot, NodeSpec, Param, ShowIf

UUID_RE = re.compile(
    r"^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$"
)


@dataclass(frozen=True)
class Issue:
    path: str
    message: str

    def as_dict(self) -> dict[str, str]:
        return {"path": self.path, "message": self.message}


def _num(v: float) -> str:
    return str(int(v)) if float(v).is_integer() else str(v)


def _empty(v: Any) -> bool:
    return v is None or v == "" or v == [] or v == {}


def _is_number(v: Any) -> bool:
    return isinstance(v, int | float) and not isinstance(v, bool)


def visible(show_if: ShowIf | None, values: dict[str, Any], params: list[Param]) -> bool:
    if show_if is None:
        return True
    ref = next((p for p in params if p.key == show_if.field), None)
    if ref is not None and not visible(ref.show_if, values, params):
        return False
    current = values.get(show_if.field, ref.default if ref else None)
    if show_if.in_ is not None and current not in show_if.in_:
        return False
    if show_if.not_in is not None and current in show_if.not_in:
        return False
    return True


def _has_expression(v: Any) -> bool:
    return isinstance(v, str) and "{{" in v


def _check(p: Param, v: Any, path: str, out: list[Issue]) -> None:
    if _empty(v):
        if p.required:
            out.append(Issue(path, "Required"))
        return
    k = p.kind
    if k in ("string", "text", "code"):
        if not isinstance(v, str):
            out.append(Issue(path, "Must be text"))
            return
        if p.max_length is not None and len(v) > p.max_length:
            out.append(Issue(path, f"Must be at most {p.max_length} characters"))
        if p.pattern and not (p.expressions and _has_expression(v)) and not re.search(p.pattern, v):
            out.append(Issue(path, p.pattern_message or "Invalid format"))
    elif k in ("number", "integer"):
        if _has_expression(v) and p.expressions:
            return
        if not _is_number(v):
            out.append(Issue(path, "Must be a number"))
            return
        if k == "integer" and not float(v).is_integer():
            out.append(Issue(path, "Must be a whole number"))
            return
        if p.min is not None and v < p.min:
            out.append(Issue(path, f"Must be at least {_num(p.min)}"))
        if p.max is not None and v > p.max:
            out.append(Issue(path, f"Must be at most {_num(p.max)}"))
    elif k == "boolean":
        if not isinstance(v, bool):
            out.append(Issue(path, "Must be on or off"))
    elif k == "select":
        if v not in [o.value for o in p.options]:
            out.append(Issue(path, "Choose one of the options"))
    elif k == "multiselect":
        allowed = {o.value for o in p.options}
        if not isinstance(v, list) or any(x not in allowed for x in v):
            out.append(Issue(path, "Choose from the options"))
    elif k == "json":
        pass  # any JSON value; the form only stores what parsed
    elif k == "list":
        if not isinstance(v, list) or any(not isinstance(x, str) for x in v):
            out.append(Issue(path, "Must be a list of text values"))
            return
        _count(p, v, path, out)
    elif k == "keyvalue":
        if not isinstance(v, list) or any(
            not isinstance(r, dict)
            or not isinstance(r.get("key"), str)
            or not isinstance(r.get("value", ""), str)
            for r in v
        ):
            out.append(Issue(path, "Must be a list of name and value pairs"))
            return
        for i, r in enumerate(v):
            if not r["key"].strip():
                out.append(Issue(f"{path}[{i}].key", "Every row needs a name"))
        _count(p, v, path, out)
    elif k == "collection":
        if not isinstance(v, list) or any(not isinstance(r, dict) for r in v):
            out.append(Issue(path, "Must be a list"))
            return
        _count(p, v, path, out)
        for i, row in enumerate(v):
            _params(p.fields, row, f"{path}[{i}]", out)


def _count(p: Param, v: list[Any], path: str, out: list[Issue]) -> None:
    if p.min_items is not None and len(v) < p.min_items:
        out.append(Issue(path, f"Add at least {p.min_items}"))
    if p.max_items is not None and len(v) > p.max_items:
        out.append(Issue(path, f"At most {p.max_items} allowed"))


def _params(params: list[Param], values: dict[str, Any], prefix: str, out: list[Issue]) -> None:
    for p in params:
        if visible(p.show_if, values, params):
            _check(p, values.get(p.key), f"{prefix}.{p.key}", out)


def visible_slots(spec: NodeSpec, parameters: dict[str, Any]) -> list[CredentialSlot]:
    return [s for s in spec.credentials if visible(s.show_if, parameters, spec.parameters)]


def validate_node(
    spec: NodeSpec, parameters: dict[str, Any], credentials: dict[str, str]
) -> list[Issue]:
    """Issues with one node's settings. Hidden fields (show_if) are not checked."""
    out: list[Issue] = []
    _params(spec.parameters, parameters or {}, "parameters", out)
    for slot in visible_slots(spec, parameters or {}):
        cid = (credentials or {}).get(slot.key)
        if not cid:
            if slot.required:
                out.append(Issue(f"credentials.{slot.key}", "Choose a credential"))
        elif not UUID_RE.match(cid):
            out.append(Issue(f"credentials.{slot.key}", "Choose a credential"))
    return out
