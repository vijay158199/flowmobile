/** The workflow JSON document, schema version 1. Mirrors apps/api/app/schemas/workflow_def.py. */
export interface WfNode {
  id: string;
  type: string;
  typeVersion?: number;
  name: string;
  parameters?: Record<string, unknown>;
  credentials?: Record<string, string>;
  retry?: { maxAttempts?: number; backoff?: "fixed" | "exponential"; baseMs?: number } | null;
  timeoutSeconds?: number | null;
  onError?: "stop" | "continue" | "route";
  disabled?: boolean;
  notes?: string;
}

export interface WfEdge {
  id: string;
  source: string;
  sourceHandle?: string;
  target: string;
  targetHandle?: string;
}

export interface WfViewport {
  x: number;
  y: number;
  zoom: number;
}

export interface WorkflowDoc {
  schemaVersion: "1";
  name?: string;
  settings?: Record<string, unknown>;
  nodes: WfNode[];
  edges: WfEdge[];
  ui: { viewport: WfViewport; positions: Record<string, [number, number]> };
}

export function emptyDoc(name = ""): WorkflowDoc {
  return { schemaVersion: "1", name, settings: {}, nodes: [], edges: [], ui: { viewport: { x: 0, y: 0, zoom: 1 }, positions: {} } };
}
