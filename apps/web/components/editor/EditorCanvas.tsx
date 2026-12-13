"use client";

import "@xyflow/react/dist/style.css";

import {
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type Connection,
  type Edge,
  type OnEdgesChange,
  type OnNodesChange,
  type Viewport,
} from "@xyflow/react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { CATEGORY_COLORS, nodeSpec } from "@/lib/nodes/registry";
import type { NodeSpec } from "@/lib/nodes/types";
import type { LocalDraft } from "@/lib/offline/db";
import {
  canConnect,
  createNode,
  docToFlow,
  flowToDoc,
  newId,
  parseImportedDoc,
  uniqueName,
  type FlowEdge,
  type FlowNode,
} from "@/lib/workflow/convert";
import { History } from "@/lib/workflow/history";
import type { WfNode, WorkflowDoc } from "@/lib/workflow/types";
import { useUi } from "@/stores/ui";

import { ContextMenu, type MenuItem } from "./ContextMenu";
import { EditorTopBar, type OverflowItem } from "./EditorTopBar";
import { ConflictSheet, RenameNodeSheet } from "./EditorSheets";
import { NodeDrawer } from "./NodeDrawer";
import { SelectionBar, type BarAction } from "./SelectionBar";
import { NodeConfigPanel } from "@/components/node-config/NodeConfigPanel";
import { useAutosave } from "./useAutosave";
import { useLongPress } from "./useLongPress";
import { nodeTypes } from "./WorkflowNode";

interface Snapshot {
  nodes: FlowNode[];
  edges: FlowEdge[];
}

type MenuTarget =
  | { kind: "node"; id: string; x: number; y: number }
  | { kind: "edge"; id: string; x: number; y: number }
  | { kind: "pane"; x: number; y: number; flow: { x: number; y: number } };

interface Menu {
  x: number;
  y: number;
  title?: string;
  items: MenuItem[];
}

const NODE_W = 220;
const GAP_X = 300;

const defaultEdgeOptions = { interactionWidth: 28 };
const proOptions = { hideAttribution: false };

function useIsDesktop() {
  const [desktop, setDesktop] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px) and (pointer: fine)");
    const on = () => setDesktop(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  return desktop;
}

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(t.tagName) || !!t.closest("dialog[open]"));
}

/**
 * The workflow canvas: renders the graph, turns gestures into edits, keeps undo history and hands
 * the resulting document to autosave. It never executes anything; running belongs to the server.
 */
export function EditorCanvas({ draft, readOnly }: { draft: LocalDraft; readOnly: boolean }) {
  const rf = useReactFlow<FlowNode, FlowEdge>();
  const toast = useUi((s) => s.toast);
  const desktop = useIsDesktop();

  const initial = useMemo(() => docToFlow(draft.doc), [draft.doc]);
  const [nodes, setNodes] = useState<FlowNode[]>(initial.nodes);
  const [edges, setEdges] = useState<FlowEdge[]>(initial.edges);
  const viewport = useRef<Viewport>(initial.viewport);
  const [viewTick, setViewTick] = useState(0);

  // Latest graph for callbacks that must not re-subscribe on every change.
  const graph = useRef<Snapshot>({ nodes, edges });
  useEffect(() => {
    graph.current = { nodes, edges };
  }, [nodes, edges]);

  // ---------- undo / redo ----------
  const history = useRef(new History<Snapshot>());
  const [canUndo, setCanUndo] = useState(false);
  const [canRedo, setCanRedo] = useState(false);
  const syncHistory = useCallback(() => {
    setCanUndo(history.current.canUndo);
    setCanRedo(history.current.canRedo);
  }, []);
  const record = useCallback(() => {
    history.current.push(graph.current);
    syncHistory();
  }, [syncHistory]);
  const restore = useCallback((s: Snapshot) => {
    setNodes(s.nodes.map((n) => ({ ...n, selected: false, dragging: false })));
    setEdges(s.edges.map((e) => ({ ...e, selected: false })));
  }, []);
  const undo = useCallback(() => {
    const prev = history.current.undo(graph.current);
    if (prev) restore(prev);
    syncHistory();
  }, [restore, syncHistory]);
  const redo = useCallback(() => {
    const next = history.current.redo(graph.current);
    if (next) restore(next);
    syncHistory();
  }, [restore, syncHistory]);

  // ---------- autosave ----------
  const getDoc = useCallback(
    (): WorkflowDoc => flowToDoc(graph.current.nodes, graph.current.edges, viewport.current, { name: draft.name, settings: draft.doc.settings }),
    [draft.name, draft.doc.settings],
  );
  const save = useAutosave({ draft, readOnly, getDoc, changeKey: useMemo(() => ({ nodes, edges, viewTick }), [nodes, edges, viewTick]) });
  const [conflictOpen, setConflictOpen] = useState(save.status === "conflict");
  useEffect(() => {
    // Open the chooser whenever a new conflict arrives.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (save.conflict) setConflictOpen(true);
  }, [save.conflict]);

  // ---------- React Flow change handlers ----------
  const onNodesChange: OnNodesChange<FlowNode> = useCallback((changes) => setNodes((nds) => changes.applyTo(nds)), []);
  const onEdgesChange: OnEdgesChange<FlowEdge> = useCallback((changes) => setEdges((eds) => changes.applyTo(eds)), []);
  const onBeforeDelete = useCallback(async () => {
    if (readOnly) return false;
    record();
    return true;
  }, [readOnly, record]);
  const isValidConnection = useCallback(
    (c: Connection | Edge) => canConnect(c, graph.current.nodes, graph.current.edges),
    [],
  );
  const onConnect = useCallback(
    (c: Connection) => {
      if (!canConnect(c, graph.current.nodes, graph.current.edges)) return;
      record();
      setEdges((es) => [
        ...es,
        { id: newId("e"), source: c.source, target: c.target, sourceHandle: c.sourceHandle ?? "main", targetHandle: c.targetHandle ?? "main" },
      ]);
    },
    [record],
  );

  // ---------- editing actions ----------
  const takenNames = () => graph.current.nodes.map((n) => n.data.wf.name);
  const selectedIds = nodes.filter((n) => n.selected).map((n) => n.id);

  const [drawer, setDrawer] = useState<{ at?: { x: number; y: number }; after?: string } | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [menu, setMenu] = useState<Menu | null>(null);

  // ---------- node settings ----------
  const [configId, setConfigId] = useState<string | null>(null);
  // One undo step per settings session: snapshot before the first edit only.
  const configRecorded = useRef(false);
  const openConfig = useCallback((id: string) => {
    configRecorded.current = false;
    setMenu(null);
    setConfigId(id);
  }, []);
  const closeConfig = useCallback(() => setConfigId(null), []);
  const changeConfig = useCallback(
    (wf: WfNode) => {
      if (!configRecorded.current) {
        configRecorded.current = true;
        record();
      }
      setNodes((cur) => cur.map((n) => (n.id === wf.id ? { ...n, data: { wf } } : n)));
    },
    [record],
  );

  const closeMenu = useCallback(() => setMenu(null), []);

  const viewCenter = () => {
    const el = document.querySelector(".fm-canvas")?.getBoundingClientRect();
    const p = rf.screenToFlowPosition({ x: (el?.left ?? 0) + (el?.width ?? 0) / 2, y: (el?.top ?? 0) + (el?.height ?? 0) / 2 });
    return { x: p.x - NODE_W / 2, y: p.y - 32 };
  };

  const addNode = useCallback(
    (spec: NodeSpec, at?: { x: number; y: number }, afterId?: string) => {
      const { nodes: ns } = graph.current;
      const wf = createNode(spec.type, ns.map((n) => n.data.wf.name));
      const after = afterId ? ns.find((n) => n.id === afterId) : undefined;
      // To the right of the node it follows, or mid-screen; then nudged down past anything there.
      const position = after ? { x: after.position.x + GAP_X, y: after.position.y } : (at ?? viewCenter());
      const overlaps = (n: FlowNode) =>
        Math.abs(n.position.x - position.x) < NODE_W + 20 &&
        position.y > n.position.y - 90 &&
        position.y < n.position.y + (n.measured?.height ?? 70) + 20;
      for (let guard = 0; guard < 200 && ns.some(overlaps); guard++) position.y += 40;
      record();
      setNodes((cur) => [...cur.map((n) => ({ ...n, selected: false })), { id: wf.id, type: "workflow", position, data: { wf }, selected: true }]);
      if (after) {
        const conn = { source: after.id, sourceHandle: nodeSpec(after.data.wf.type)?.outputs[0] ?? "main", target: wf.id, targetHandle: "main" };
        if (spec.inputs.length && conn.sourceHandle) setEdges((es) => [...es, { id: newId("e"), ...conn }]);
      }
      // Bring the new node (and the one it follows) into view; a node placed by long-press already is.
      if (!at) {
        const focus = after ? [{ id: after.id }, { id: wf.id }] : [{ id: wf.id }];
        setTimeout(() => void rf.fitView({ nodes: focus, maxZoom: 1, padding: 0.3, duration: 200 }), 50);
      }
    },
    // viewCenter reads the live viewport; rf is stable
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [record, rf],
  );

  const duplicate = useCallback(
    (ids: string[]) => {
      if (!ids.length) return;
      record();
      const taken = takenNames();
      const copies: FlowNode[] = graph.current.nodes
        .filter((n) => ids.includes(n.id))
        .map((n) => {
          const name = uniqueName(n.data.wf.name, taken);
          taken.push(name);
          const id = newId("n");
          return { id, type: "workflow", position: { x: n.position.x + 40, y: n.position.y + 60 }, selected: true, data: { wf: { ...n.data.wf, id, name } } };
        });
      setNodes((cur) => [...cur.map((n) => ({ ...n, selected: false })), ...copies]);
    },
    [record],
  );

  const setDisabled = useCallback(
    (ids: string[], disabled: boolean) => {
      record();
      setNodes((cur) => cur.map((n) => (ids.includes(n.id) ? { ...n, data: { wf: { ...n.data.wf, disabled } } } : n)));
    },
    [record],
  );

  const rename = useCallback(
    (id: string, name: string) => {
      record();
      setNodes((cur) => cur.map((n) => (n.id === id ? { ...n, data: { wf: { ...n.data.wf, name } } } : n)));
    },
    [record],
  );

  const remove = useCallback(
    (nodeIds: string[], edgeIds: string[] = []) =>
      void rf.deleteElements({ nodes: nodeIds.map((id) => ({ id })), edges: edgeIds.map((id) => ({ id })) }),
    [rf],
  );

  const selectAll = useCallback(() => {
    setNodes((cur) => cur.map((n) => ({ ...n, selected: true })));
  }, []);

  const fit = useCallback(() => void rf.fitView({ padding: 0.2, maxZoom: 1.2, duration: 200 }), [rf]);

  // ---------- import / export ----------
  const fileInput = useRef<HTMLInputElement>(null);
  const exportJson = () => {
    const doc = getDoc();
    const blob = new Blob([JSON.stringify(doc, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${draft.name.trim().replace(/[^\w-]+/g, "-").replace(/^-+|-+$/g, "").toLowerCase() || "workflow"}.flow.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const importFile = async (file: File) => {
    if (file.size > 1_000_000) return toast({ message: "That file is larger than the 1 MB workflow limit." });
    try {
      const doc = parseImportedDoc(await file.text());
      record();
      const flow = docToFlow(doc);
      setNodes(flow.nodes);
      setEdges(flow.edges);
      requestAnimationFrame(fit);
      toast({ message: `Imported ${doc.nodes.length} ${doc.nodes.length === 1 ? "node" : "nodes"}`, action: { label: "Undo", run: undo } });
    } catch (e) {
      toast({ message: e instanceof Error ? e.message : "Couldn't import that file." });
    }
  };

  // ---------- conflict ----------
  const applyTheirs = async () => {
    setConflictOpen(false);
    const doc = await save.acceptTheirs();
    if (!doc) return;
    record();
    const flow = docToFlow(doc);
    viewport.current = flow.viewport;
    save.markClean(flowToDoc(flow.nodes, flow.edges, flow.viewport, { name: draft.name, settings: draft.doc.settings }));
    setNodes(flow.nodes);
    setEdges(flow.edges);
    void rf.setViewport(flow.viewport);
  };

  // ---------- context menus (right-click, long-press) ----------
  const menuItems = (m: MenuTarget): { title?: string; items: MenuItem[] } => {
    if (m.kind === "pane") {
      return {
        items: [
          ...(readOnly ? [] : [{ label: "Add node here", icon: "plus" as const, run: () => setDrawer({ at: { x: m.flow.x - NODE_W / 2, y: m.flow.y - 32 } }) }]),
          { label: "Fit to screen", icon: "fit", run: fit },
          ...(readOnly ? [] : [{ label: "Select all", icon: "check" as const, run: selectAll, disabled: !nodes.length }]),
        ],
      };
    }
    if (m.kind === "edge") {
      return { title: "Connection", items: readOnly ? [] : [{ label: "Delete connection", icon: "trash", danger: true, run: () => remove([], [m.id]) }] };
    }
    const node = nodes.find((n) => n.id === m.id);
    if (!node) return { items: [] };
    // Act on the whole selection when the pressed node is part of it.
    const ids = node.selected && selectedIds.length > 1 ? selectedIds : [node.id];
    const many = ids.length > 1;
    const allDisabled = nodes.filter((n) => ids.includes(n.id)).every((n) => n.data.wf.disabled);
    const settingsItem: MenuItem = { label: readOnly ? "View settings" : "Open settings", icon: "settings", run: () => openConfig(node.id) };
    if (readOnly) return { title: node.data.wf.name, items: [settingsItem] };
    return {
      title: many ? `${ids.length} nodes` : node.data.wf.name,
      items: [
        ...(!many ? [settingsItem] : []),
        ...(!many && (nodeSpec(node.data.wf.type)?.outputs.length ?? 1)
          ? [{ label: "Add node after", icon: "plus" as const, run: () => setDrawer({ after: node.id }) }]
          : []),
        ...(!many ? [{ label: "Rename", icon: "edit" as const, run: () => setRenaming(node.id) }] : []),
        { label: "Duplicate", icon: "copy", run: () => duplicate(ids) },
        { label: allDisabled ? "Enable" : "Disable", icon: "power", run: () => setDisabled(ids, !allDisabled) },
        { label: "Delete", icon: "trash", danger: true, run: () => remove(ids) },
      ],
    };
  };

  const openMenu = (m: MenuTarget) => {
    const spec = menuItems(m);
    if (spec.items.length) setMenu({ x: m.x, y: m.y, ...spec });
  };
  const openMenuFor = (target: Element, x: number, y: number) => {
    const nodeEl = target.closest(".react-flow__node");
    const edgeEl = target.closest(".react-flow__edge");
    const nodeId = nodeEl?.getAttribute("data-id");
    if (nodeId) return openMenu({ kind: "node", id: nodeId, x, y });
    const edgeId = edgeEl?.getAttribute("data-id") ?? edgeEl?.getAttribute("data-testid")?.replace(/^rf__edge-/, "");
    if (edgeId) return openMenu({ kind: "edge", id: edgeId, x, y });
    if (target.closest(".react-flow__pane, .react-flow__renderer")) {
      openMenu({ kind: "pane", x, y, flow: rf.screenToFlowPosition({ x, y }) });
    }
  };
  const longPress = useLongPress(openMenuFor);
  const onContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    longPress.cancel();
    if (longPress.justFired()) return; // Android fires both; the long-press already opened it
    openMenuFor(e.target as Element, e.clientX, e.clientY);
  };

  // ---------- keyboard shortcuts ----------
  useEffect(() => {
    if (readOnly || configId) return; // the settings panel owns the keyboard while open
    const onKey = (e: KeyboardEvent) => {
      if (isTyping(e)) return;
      const mod = e.ctrlKey || e.metaKey;
      const k = e.key.toLowerCase();
      if (mod && k === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      } else if (mod && ((k === "z" && e.shiftKey) || k === "y")) {
        e.preventDefault();
        redo();
      } else if (mod && k === "d") {
        e.preventDefault();
        duplicate(graph.current.nodes.filter((n) => n.selected).map((n) => n.id));
      } else if (mod && k === "a") {
        e.preventDefault();
        selectAll();
      } else if (mod && k === "s") {
        e.preventDefault();
        void save.flush();
      } else if (!mod && k === "enter") {
        const sel = graph.current.nodes.filter((n) => n.selected);
        if (sel.length === 1 && !(e.target as Element | null)?.closest?.("button, a, [role=dialog], [role=menu]")) {
          e.preventDefault();
          openConfig(sel[0].id);
        }
      } else if (!mod && k === "n") {
        e.preventDefault();
        const sel = graph.current.nodes.filter((n) => n.selected);
        setDrawer(sel.length === 1 ? { after: sel[0].id } : {});
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readOnly, configId, undo, redo, duplicate, selectAll, save, openConfig]);

  // ---------- render ----------
  const overflow: OverflowItem[] = [
    { label: "Fit to screen", icon: "fit", run: fit, disabled: !nodes.length },
    ...(readOnly ? [] : [{ label: "Select all", icon: "check" as const, run: selectAll, disabled: !nodes.length }]),
    { label: "Export JSON", icon: "download", run: exportJson },
    ...(readOnly ? [] : [{ label: "Import JSON", icon: "upload" as const, run: () => fileInput.current?.click() }]),
  ];

  const single = selectedIds.length === 1 ? nodes.find((n) => n.id === selectedIds[0]) : undefined;
  const allSelectedDisabled = selectedIds.length > 0 && nodes.filter((n) => n.selected).every((n) => n.data.wf.disabled);
  const barActions: BarAction[] = [
    ...(single ? [{ label: "Settings", icon: "settings" as const, run: () => openConfig(single.id) }] : []),
    ...(single && (nodeSpec(single.data.wf.type)?.outputs.length ?? 1)
      ? [{ label: "Add after", icon: "plus" as const, run: () => setDrawer({ after: single.id }) }]
      : []),
    ...(single ? [{ label: "Rename", icon: "edit" as const, run: () => setRenaming(single.id) }] : []),
    { label: "Duplicate", icon: "copy", run: () => duplicate(selectedIds) },
    { label: allSelectedDisabled ? "Enable" : "Disable", icon: "power", run: () => setDisabled(selectedIds, !allSelectedDisabled) },
    { label: "Delete", icon: "trash", danger: true, run: () => remove(selectedIds) },
  ];

  const configNode = configId ? nodes.find((n) => n.id === configId) : undefined;
  const renamingNode = renaming ? nodes.find((n) => n.id === renaming) : undefined;
  const afterNode = drawer?.after ? nodes.find((n) => n.id === drawer.after) : undefined;

  return (
    <>
      <EditorTopBar
        name={draft.name}
        status={save.status}
        canUndo={canUndo}
        canRedo={canRedo}
        onUndo={undo}
        onRedo={redo}
        onStatusClick={save.status === "conflict" ? () => setConflictOpen(true) : save.status === "error" ? save.retry : undefined}
        menu={overflow}
      />
      {save.status === "error" && save.error && (
        <p role="alert" className="border-b border-danger/30 bg-danger/10 px-4 py-2 text-sm text-danger">
          {save.error}
        </p>
      )}
      <div
        className="fm-canvas relative min-h-0 flex-1"
        data-testid="canvas"
        onContextMenu={onContextMenu}
        {...longPress.handlers}
      >
        <ReactFlow<FlowNode, FlowEdge>
          nodes={nodes}
          edges={edges}
          nodeTypes={nodeTypes}
          onNodesChange={onNodesChange}
          onEdgesChange={onEdgesChange}
          onConnect={onConnect}
          isValidConnection={isValidConnection}
          onBeforeDelete={onBeforeDelete}
          onNodeDragStart={readOnly ? undefined : record}
          onSelectionDragStart={readOnly ? undefined : record}
          onMoveEnd={(_, vp) => {
            viewport.current = vp;
            setViewTick((t) => t + 1);
          }}
          onPaneClick={() => setMenu(null)}
          onNodeDoubleClick={(_, n) => openConfig(n.id)}
          defaultViewport={initial.viewport}
          defaultEdgeOptions={defaultEdgeOptions}
          nodesDraggable={!readOnly}
          nodesConnectable={!readOnly}
          connectOnClick={!readOnly}
          deleteKeyCode={readOnly ? null : ["Delete", "Backspace"]}
          multiSelectionKeyCode={["Shift", "Meta", "Control"]}
          selectionKeyCode="Shift"
          zoomOnDoubleClick={false}
          minZoom={0.2}
          maxZoom={2}
          proOptions={proOptions}
        >
          <Background variant={BackgroundVariant.Dots} gap={20} size={1.5} />
          <Controls showInteractive={false} position="bottom-left" className={desktop ? "" : "!mb-24"} />
          {desktop && (
            <MiniMap
              pannable
              zoomable
              position="bottom-right"
              nodeColor={(n) => {
                const spec = nodeSpec((n as FlowNode).data.wf.type);
                return spec ? CATEGORY_COLORS[spec.category] : "#888";
              }}
            />
          )}
        </ReactFlow>

        {nodes.length === 0 && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center p-6">
            <div className="pointer-events-auto flex max-w-xs flex-col items-center gap-3 rounded-3xl border border-border bg-surface p-5 text-center shadow-sm">
              <p className="font-semibold">Start with a trigger</p>
              <p className="text-sm text-muted">
                {readOnly
                  ? "This workflow has no nodes yet."
                  : "A trigger decides when the workflow runs. Then add steps and connect them by dragging, or tapping one dot then another."}
              </p>
              {!readOnly && <Button onClick={() => setDrawer({})}>Add first node</Button>}
            </div>
          </div>
        )}

        {!readOnly && (
          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end gap-2 p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:pr-60">
            {selectedIds.length > 0 ? (
              <SelectionBar count={selectedIds.length} actions={barActions} />
            ) : (
              nodes.length > 0 && (
                <button
                  type="button"
                  onClick={() => setDrawer({})}
                  aria-label="Add node"
                  className="pointer-events-auto ml-auto flex h-14 items-center gap-2 rounded-full bg-primary px-5 font-semibold text-primary-contrast shadow-lg"
                >
                  <Icon name="plus" />
                  Add node
                </button>
              )
            )}
          </div>
        )}
      </div>

      {configNode && (
        <NodeConfigPanel
          key={configNode.id}
          node={configNode.data.wf}
          otherNames={nodes.filter((n) => n.id !== configNode.id).map((n) => n.data.wf.name)}
          readOnly={readOnly}
          onChange={changeConfig}
          onClose={closeConfig}
        />
      )}

      {menu && <ContextMenu x={menu.x} y={menu.y} title={menu.title} items={menu.items} onClose={closeMenu} />}

      <NodeDrawer
        open={drawer !== null}
        onClose={() => setDrawer(null)}
        connectHint={afterNode?.data.wf.name}
        onPick={(spec) => {
          const d = drawer;
          setDrawer(null);
          addNode(spec, d?.at, d?.after);
        }}
      />
      <RenameNodeSheet
        current={renamingNode?.data.wf.name ?? null}
        taken={nodes.filter((n) => n.id !== renaming).map((n) => n.data.wf.name)}
        onClose={() => setRenaming(null)}
        onRename={(name) => renaming && rename(renaming, name)}
      />
      <ConflictSheet
        open={conflictOpen && !!save.conflict}
        myNodes={nodes.length}
        serverNodes={save.conflict?.serverDoc.nodes.length ?? 0}
        onClose={() => setConflictOpen(false)}
        onKeepMine={() => {
          setConflictOpen(false);
          void save.keepMine();
        }}
        onUseTheirs={() => void applyTheirs()}
      />
      <input
        ref={fileInput}
        type="file"
        accept="application/json,.json"
        hidden
        data-testid="import-input"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void importFile(f);
        }}
      />
    </>
  );
}
