/**
 * Conversion between the workflow document (what the server stores and runs) and React Flow's
 * render state. Only `ui` carries visual data; the engine never reads it.
 */
import type { Edge, Node } from "@xyflow/react";

import { nodeSpec } from "@/lib/nodes/registry";
import { defaultParameters } from "@/lib/nodes/validate";

import type { WfEdge, WfNode, WfViewport, WorkflowDoc } from "./types";

export interface FlowNodeData extends Record<string, unknown> {
  wf: WfNode;
}

export type FlowNode = Node<FlowNodeData, "workflow">;
export type FlowEdge = Edge;

export function docToFlow(doc: WorkflowDoc): { nodes: FlowNode[]; edges: FlowEdge[]; viewport: WfViewport } {
  const nodes: FlowNode[] = doc.nodes.map((n, i) => {
    const pos = doc.ui?.positions?.[n.id] ?? [i * 260, 0];
    return { id: n.id, type: "workflow", position: { x: pos[0], y: pos[1] }, data: { wf: n } };
  });
  const edges: FlowEdge[] = doc.edges.map(edgeToFlow);
  return { nodes, edges, viewport: doc.ui?.viewport ?? { x: 0, y: 0, zoom: 1 } };
}

export function edgeToFlow(e: WfEdge): FlowEdge {
  return {
    id: e.id,
    source: e.source,
    target: e.target,
    sourceHandle: e.sourceHandle ?? "main",
    targetHandle: e.targetHandle ?? "main",
  };
}

const round = (v: number) => Math.round(v * 10) / 10;

export function flowToDoc(
  nodes: FlowNode[],
  edges: FlowEdge[],
  viewport: WfViewport,
  base: Partial<WorkflowDoc> = {},
): WorkflowDoc {
  const positions: Record<string, [number, number]> = {};
  for (const n of nodes) positions[n.id] = [round(n.position.x), round(n.position.y)];
  return {
    schemaVersion: "1",
    name: base.name ?? "",
    settings: base.settings ?? {},
    nodes: nodes.map((n) => n.data.wf),
    edges: edges.map((e) => ({
      id: e.id,
      source: e.source,
      sourceHandle: e.sourceHandle ?? "main",
      target: e.target,
      targetHandle: e.targetHandle ?? "main",
    })),
    ui: { viewport: { x: round(viewport.x), y: round(viewport.y), zoom: Math.round(viewport.zoom * 1000) / 1000 }, positions },
  };
}

/** "Manual", then "Manual 2", "Manual 3"... Names must be unique (case-insensitive). */
export function uniqueName(base: string, taken: Iterable<string>): string {
  const lower = new Set([...taken].map((t) => t.toLowerCase()));
  if (!lower.has(base.toLowerCase())) return base;
  for (let i = 2; ; i++) {
    const candidate = `${base} ${i}`;
    if (!lower.has(candidate.toLowerCase())) return candidate;
  }
}

export function newId(prefix: string) {
  return `${prefix}_${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
}

/** A new node of `type` with the type's default parameters, timeout and retry policy. */
export function createNode(type: string, takenNames: Iterable<string>): WfNode {
  const spec = nodeSpec(type);
  const node: WfNode = {
    id: newId("n"),
    type,
    typeVersion: spec?.typeVersion ?? 1,
    name: uniqueName(spec?.name ?? type, takenNames),
    parameters: spec ? defaultParameters(spec) : {},
    credentials: {},
    onError: "stop",
    disabled: false,
  };
  if (spec?.defaultTimeoutSeconds) node.timeoutSeconds = spec.defaultTimeoutSeconds;
  if (spec && spec.defaultMaxAttempts > 1)
    node.retry = { maxAttempts: spec.defaultMaxAttempts, backoff: "exponential", baseMs: 1000 };
  return node;
}

/** Is this connection allowed? Same rules the server enforces, plus handle existence. */
export function canConnect(
  conn: { source: string | null; target: string | null; sourceHandle?: string | null; targetHandle?: string | null },
  nodes: FlowNode[],
  edges: FlowEdge[],
): boolean {
  if (!conn.source || !conn.target || conn.source === conn.target) return false;
  const src = nodes.find((n) => n.id === conn.source);
  const tgt = nodes.find((n) => n.id === conn.target);
  if (!src || !tgt) return false;
  const sh = conn.sourceHandle ?? "main";
  const th = conn.targetHandle ?? "main";
  const sSpec = nodeSpec(src.data.wf.type);
  const tSpec = nodeSpec(tgt.data.wf.type);
  if (sSpec && !sSpec.outputs.includes(sh)) return false;
  if (tSpec && !tSpec.inputs.includes(th)) return false;
  return !edges.some(
    (e) => e.source === conn.source && e.target === conn.target && (e.sourceHandle ?? "main") === sh && (e.targetHandle ?? "main") === th,
  );
}

/** Fill in optional parts so the editor can rely on them. Input must already have nodes/edges arrays. */
export function normalizeDoc(d: Partial<WorkflowDoc> & Pick<WorkflowDoc, "nodes" | "edges">): WorkflowDoc {
  return {
    schemaVersion: "1",
    name: d.name ?? "",
    settings: d.settings ?? {},
    nodes: d.nodes,
    edges: d.edges.map((e) => ({ ...e, sourceHandle: e.sourceHandle ?? "main", targetHandle: e.targetHandle ?? "main" })),
    ui: { viewport: d.ui?.viewport ?? { x: 0, y: 0, zoom: 1 }, positions: d.ui?.positions ?? {} },
  };
}

/** Client-side check for imported files; the server does the authoritative validation on save. */
export function parseImportedDoc(text: string): WorkflowDoc {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error("That file isn't valid JSON.");
  }
  const d = raw as Partial<WorkflowDoc>;
  if (!d || typeof d !== "object" || d.schemaVersion !== "1" || !Array.isArray(d.nodes) || !Array.isArray(d.edges)) {
    throw new Error("That file isn't a FlowMobile workflow (schema version 1).");
  }
  const ids = new Set<string>();
  const names = new Set<string>();
  for (const n of d.nodes) {
    if (!n || typeof n.id !== "string" || typeof n.type !== "string" || typeof n.name !== "string") {
      throw new Error("A node in that file is missing its id, type or name.");
    }
    if (ids.has(n.id)) throw new Error(`Two nodes in that file share the id "${n.id}".`);
    if (names.has(n.name.trim().toLowerCase())) throw new Error(`Two nodes in that file are both named "${n.name}".`);
    ids.add(n.id);
    names.add(n.name.trim().toLowerCase());
  }
  for (const e of d.edges) {
    if (!e || typeof e.id !== "string" || !ids.has(e.source) || !ids.has(e.target)) {
      throw new Error("A connection in that file points at a missing node.");
    }
  }
  return normalizeDoc(d as WorkflowDoc);
}
