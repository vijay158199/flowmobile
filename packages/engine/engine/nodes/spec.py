"""The node contract: what a node type declares about itself.

The registry built from these specs is served to the app at GET /api/node-types, which renders the
library and the configuration forms from it. Nothing in the app is written per node type.
"""

from __future__ import annotations

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

Category = Literal["trigger", "ai", "data", "logic", "integration", "output"]

ParamKind = Literal[
    "string",  # one line; may contain {{ expressions }}
    "text",  # multi-line
    "number",
    "integer",
    "boolean",
    "select",
    "multiselect",
    "json",  # a JSON value typed by the user
    "code",  # source code (language set by `language`)
    "keyvalue",  # list of {key, value} pairs, e.g. headers
    "list",  # list of strings
    "collection",  # list of objects described by `fields`
]


class _Model(BaseModel):
    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True, frozen=True)


class Option(_Model):
    value: str
    label: str


class ShowIf(_Model):
    """Show a field only when a sibling field has (or doesn't have) one of these values."""

    field: str
    in_: list[Any] | None = Field(default=None, alias="in")
    not_in: list[Any] | None = None


class Param(_Model):
    key: str = Field(pattern=r"^[a-zA-Z][a-zA-Z0-9_]{0,63}$")
    label: str
    kind: ParamKind
    required: bool = False
    default: Any = None
    help: str = ""
    placeholder: str = ""
    options: list[Option] = []
    min: float | None = None
    max: float | None = None
    max_length: int | None = None
    pattern: str | None = None
    pattern_message: str | None = None
    language: Literal["python", "javascript", "sql", "json"] | None = None
    # String-like fields accept {{ expressions }} evaluated on the server at run time (Phase 7).
    expressions: bool = True
    show_if: ShowIf | None = None
    fields: list[Param] = []
    min_items: int | None = None
    max_items: int | None = None


class CredentialSlot(_Model):
    key: str
    label: str
    types: list[str]
    required: bool = True
    show_if: ShowIf | None = None


class NodeSpec(_Model):
    type: str = Field(pattern=r"^[a-z_]+\.[a-z0-9_]+$")
    type_version: int = 1
    name: str
    category: Category
    description: str
    # The phase that makes this node runnable; until then it can be placed and configured.
    phase: int
    inputs: list[str]
    outputs: list[str]
    parameters: list[Param] = []
    credentials: list[CredentialSlot] = []
    # Defaults applied to new nodes of this type.
    default_timeout_seconds: int | None = None
    default_max_attempts: int = 1


def opts(*pairs: str | tuple[str, str]) -> list[Option]:
    """opts("a", ("b", "Label B")) -> options; a bare string is its own label."""
    return [
        Option(value=p, label=p) if isinstance(p, str) else Option(value=p[0], label=p[1])
        for p in pairs
    ]
