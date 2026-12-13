"use client";

import { useMemo, useState } from "react";

import { Sheet } from "@/components/ui/Sheet";
import { CATEGORY_COLORS, CATEGORY_LABELS, CATEGORY_ORDER, useRegistry } from "@/lib/nodes/registry";
import type { NodeSpec } from "@/lib/nodes/types";


/**
 * Searchable node library for adding a node to the canvas. Nodes can be placed and wired now; what
 * each one does when run arrives with the phase shown on it (configuration is Phase 4).
 */
export function NodeDrawer({
  open,
  onClose,
  onPick,
  connectHint,
}: {
  open: boolean;
  onClose: () => void;
  onPick: (node: NodeSpec) => void;
  /** Name of the node the new one will be connected after, if any. */
  connectHint?: string | null;
}) {
  const [query, setQuery] = useState("");
  const NODES = useRegistry((s) => s.registry.nodes);
  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hits = q
      ? NODES.filter((n) => n.name.toLowerCase().includes(q) || n.description.toLowerCase().includes(q))
      : NODES;
    return CATEGORY_ORDER.map((c) => ({ category: c, nodes: hits.filter((n) => n.category === c) })).filter((g) => g.nodes.length);
  }, [query, NODES]);

  const close = () => {
    setQuery("");
    onClose();
  };

  return (
    <Sheet open={open} onClose={close} title="Add a node">
      {open && (
        <div className="flex max-h-[65dvh] flex-col gap-3">
          {connectHint && <p className="text-sm text-muted">It will be connected after &ldquo;{connectHint}&rdquo;.</p>}
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search nodes"
            aria-label="Search nodes"
            className="min-h-12 rounded-xl border border-border bg-surface-2 px-3 text-base outline-none focus:border-primary"
          />
          <div className="-mx-5 flex-1 overflow-y-auto px-5">
            {groups.length === 0 && <p className="py-6 text-center text-sm text-muted">No nodes match &ldquo;{query}&rdquo;.</p>}
            {groups.map((g) => (
              <section key={g.category} className="mb-3">
                <h3 className="mb-1 text-xs font-semibold uppercase tracking-wide text-muted">{CATEGORY_LABELS[g.category]}</h3>
                <ul className="flex flex-col">
                  {g.nodes.map((n) => (
                    <li key={n.type}>
                      <button
                        type="button"
                        onClick={() => {
                          setQuery("");
                          onPick(n);
                        }}
                        className="flex min-h-14 w-full items-center gap-3 rounded-xl px-2 py-2 text-left hover:bg-surface-2"
                      >
                        <span aria-hidden className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: CATEGORY_COLORS[n.category] }} />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-medium">{n.name}</span>
                          <span className="block truncate text-xs text-muted">{n.description}</span>
                        </span>
                        <span className="shrink-0 text-[10px] text-muted">Runs from phase {n.phase}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}
