import { describe, expect, it } from "vitest";

import {
  canConnect,
  createNode,
  docToFlow,
  flowToDoc,
  parseImportedDoc,
  uniqueName,
  type FlowNode,
} from "@/lib/workflow/convert";
import { History } from "@/lib/workflow/history";
import type { WorkflowDoc } from "@/lib/workflow/types";

const doc: WorkflowDoc = {
  schemaVersion: "1",
  name: "Leads",
  settings: {},
  nodes: [
    { id: "n_a", type: "trigger.manual", name: "Manual" },
    { id: "n_b", type: "logic.if", name: "If" },
    { id: "n_c", type: "output.webhook_response", name: "Reply" },
  ],
  edges: [{ id: "e_1", source: "n_a", sourceHandle: "main", target: "n_b", targetHandle: "main" }],
  ui: { viewport: { x: 10, y: 20, zoom: 0.8 }, positions: { n_a: [0, 0], n_b: [300, 0], n_c: [600, 0] } },
};

describe("workflow conversion", () => {
  it("round-trips a document through the canvas unchanged", () => {
    const flow = docToFlow(doc);
    expect(flow.nodes.map((n) => n.position)).toEqual([{ x: 0, y: 0 }, { x: 300, y: 0 }, { x: 600, y: 0 }]);
    expect(flowToDoc(flow.nodes, flow.edges, flow.viewport, { name: "Leads", settings: {} })).toEqual(doc);
  });

  it("lays out nodes without a saved position and rounds positions", () => {
    const flow = docToFlow({ ...doc, ui: { viewport: { x: 0, y: 0, zoom: 1 }, positions: {} } });
    expect(flow.nodes[2].position).toEqual({ x: 520, y: 0 });
    flow.nodes[0].position = { x: 1.23456, y: -7.891 };
    expect(flowToDoc(flow.nodes, flow.edges, flow.viewport).ui.positions.n_a).toEqual([1.2, -7.9]);
  });

  it("keeps node names unique, case-insensitively", () => {
    expect(uniqueName("Manual", ["manual", "Manual 2"])).toBe("Manual 3");
    expect(uniqueName("If", ["Manual"])).toBe("If");
    const n = createNode("logic.if", ["IF"]);
    expect(n.name).toBe("IF 2");
    expect(n.id).toMatch(/^n_[0-9a-f]{12}$/);
  });

  it("only allows valid connections", () => {
    const { nodes, edges } = docToFlow(doc);
    const c = (source: string, sourceHandle: string, target: string) =>
      canConnect({ source, sourceHandle, target, targetHandle: "main" }, nodes as FlowNode[], edges);
    expect(c("n_b", "true", "n_c")).toBe(true);
    expect(c("n_b", "main", "n_c")).toBe(false); // If has true/false outputs, not main
    expect(c("n_b", "true", "n_a")).toBe(false); // triggers have no input
    expect(c("n_a", "main", "n_a")).toBe(false); // self-loop
    expect(c("n_a", "main", "n_b")).toBe(false); // duplicate
    expect(c("n_c", "main", "n_b")).toBe(false); // webhook response has no outputs
  });

  it("validates imported files", () => {
    expect(parseImportedDoc(JSON.stringify(doc)).nodes).toHaveLength(3);
    expect(() => parseImportedDoc("{nope")).toThrow(/valid JSON/);
    expect(() => parseImportedDoc(JSON.stringify({ nodes: [] }))).toThrow(/schema version 1/);
    expect(() =>
      parseImportedDoc(JSON.stringify({ ...doc, edges: [{ id: "e", source: "n_a", target: "missing" }] })),
    ).toThrow(/missing node/);
    expect(() =>
      parseImportedDoc(JSON.stringify({ ...doc, nodes: [...doc.nodes, { id: "n_d", type: "logic.if", name: "if" }] })),
    ).toThrow(/both named/);
    // Missing handles and ui are filled in.
    const bare = parseImportedDoc(JSON.stringify({ schemaVersion: "1", nodes: doc.nodes, edges: [{ id: "e", source: "n_a", target: "n_b" }] }));
    expect(bare.edges[0]).toMatchObject({ sourceHandle: "main", targetHandle: "main" });
    expect(bare.ui.viewport).toEqual({ x: 0, y: 0, zoom: 1 });
  });
});

describe("history", () => {
  it("undoes and redoes, and a new change clears redo", () => {
    const h = new History<number>();
    h.push(1);
    h.push(2);
    expect(h.undo(3)).toBe(2);
    expect(h.undo(2)).toBe(1);
    expect(h.canUndo).toBe(false);
    expect(h.redo(1)).toBe(2);
    h.push(2);
    expect(h.canRedo).toBe(false);
  });

  it("is bounded", () => {
    const h = new History<number>(3);
    for (let i = 0; i < 10; i++) h.push(i);
    expect([h.undo(10), h.undo(9), h.undo(8), h.undo(7)]).toEqual([9, 8, 7, null]);
  });
});
