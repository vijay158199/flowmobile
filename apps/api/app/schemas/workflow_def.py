"""Structural model of the workflow JSON document (schema version 1).

Phase 3 checks shape and graph integrity so a saved draft is always loadable. Phase 5 adds the
published JSON Schema and per-node parameter validation on top of this."""

from typing import Any, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

ID = r"^[A-Za-z0-9_-]{1,64}$"
NODE_TYPE = r"^[a-z_]+\.[a-z0-9_]+$"
HANDLE = r"^[A-Za-z0-9_-]{1,32}$"

MAX_NODES = 500
MAX_EDGES = 2000
MAX_DRAFT_BYTES = 1_000_000


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", populate_by_name=True)


class Retry(_Strict):
    max_attempts: int = Field(default=1, ge=1, le=10, alias="maxAttempts")
    backoff: Literal["fixed", "exponential"] = "exponential"
    base_ms: int = Field(default=1000, ge=0, le=600_000, alias="baseMs")


class Node(_Strict):
    id: str = Field(pattern=ID)
    type: str = Field(pattern=NODE_TYPE)
    type_version: int = Field(default=1, ge=1, alias="typeVersion")
    name: str = Field(min_length=1, max_length=120)
    parameters: dict[str, Any] = Field(default_factory=dict)
    credentials: dict[str, str] = Field(default_factory=dict)
    retry: Retry | None = None
    timeout_seconds: int | None = Field(default=None, ge=1, le=3600, alias="timeoutSeconds")
    on_error: Literal["stop", "continue", "route"] = Field(default="stop", alias="onError")
    disabled: bool = False
    notes: str = Field(default="", max_length=2000)


class Edge(_Strict):
    id: str = Field(pattern=ID)
    source: str = Field(pattern=ID)
    source_handle: str = Field(default="main", pattern=HANDLE, alias="sourceHandle")
    target: str = Field(pattern=ID)
    target_handle: str = Field(default="main", pattern=HANDLE, alias="targetHandle")


class Viewport(_Strict):
    x: float = 0
    y: float = 0
    zoom: float = Field(default=1, gt=0, le=10)


class Ui(_Strict):
    viewport: Viewport = Field(default_factory=Viewport)
    positions: dict[str, tuple[float, float]] = Field(default_factory=dict)


class WorkflowDefinition(_Strict):
    schema_version: Literal["1"] = Field(default="1", alias="schemaVersion")
    name: str = Field(default="", max_length=200)
    settings: dict[str, Any] = Field(default_factory=dict)
    nodes: list[Node] = Field(default_factory=list, max_length=MAX_NODES)
    edges: list[Edge] = Field(default_factory=list, max_length=MAX_EDGES)
    ui: Ui = Field(default_factory=Ui)

    @model_validator(mode="after")
    def _graph_integrity(self) -> "WorkflowDefinition":
        ids = [n.id for n in self.nodes]
        if len(ids) != len(set(ids)):
            raise ValueError("Node ids must be unique")
        names = [n.name.strip().lower() for n in self.nodes]
        if len(names) != len(set(names)):
            raise ValueError("Node names must be unique")
        edge_ids = [e.id for e in self.edges]
        if len(edge_ids) != len(set(edge_ids)):
            raise ValueError("Edge ids must be unique")
        known = set(ids)
        seen: set[tuple[str, str, str, str]] = set()
        for e in self.edges:
            if e.source not in known or e.target not in known:
                raise ValueError(f"Edge {e.id} points at a node that doesn't exist")
            if e.source == e.target:
                raise ValueError(f"Edge {e.id} connects a node to itself")
            key = (e.source, e.source_handle, e.target, e.target_handle)
            if key in seen:
                raise ValueError(f"Edge {e.id} duplicates another connection")
            seen.add(key)
        unknown_positions = set(self.ui.positions) - known
        for k in unknown_positions:
            del self.ui.positions[k]
        return self

    def dump(self) -> dict:
        return self.model_dump(mode="json", by_alias=True)
