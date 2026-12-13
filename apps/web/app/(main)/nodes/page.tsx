"use client";

import { useMemo, useState } from "react";

import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { Icon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/Sheet";
import { CATEGORY_COLORS, CATEGORY_LABELS, CATEGORY_ORDER as CATS, useRegistry } from "@/lib/nodes/registry";
import type { NodeCategory, NodeSpec } from "@/lib/nodes/types";

export default function NodeLibraryPage() {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<NodeCategory | null>(null);
  const [open, setOpen] = useState<NodeSpec | null>(null);
  const NODES = useRegistry((s) => s.registry.nodes);
  const credTypes = useRegistry((s) => s.registry.credentialTypeById);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hits = NODES.filter(
      (n) => (!cat || n.category === cat) && (!q || `${n.name} ${n.description}`.toLowerCase().includes(q)),
    );
    return CATS.map((c) => ({ c, nodes: hits.filter((n) => n.category === c) })).filter((g) => g.nodes.length);
  }, [query, cat, NODES]);

  return (
    <>
      <PageHeader title="Node Library" subtitle={`${NODES.length} nodes in 6 categories`} />
      <PageBody>
        <label className="flex min-h-12 items-center gap-2 rounded-xl border border-border bg-surface px-3 focus-within:border-primary">
          <Icon name="search" size={20} className="text-muted" />
          <span className="sr-only">Search nodes</span>
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search nodes" className="h-12 flex-1 bg-transparent text-base outline-none" />
        </label>
        <div role="group" aria-label="Category" className="-mx-5 flex gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:px-0">
          {[null, ...CATS].map((c) => (
            <button
              key={c ?? "all"}
              aria-pressed={cat === c}
              onClick={() => setCat(c)}
              className={`min-h-10 shrink-0 rounded-full border px-4 text-sm font-medium ${cat === c ? "border-primary bg-primary text-primary-contrast" : "border-border bg-surface"}`}
            >
              {c ? CATEGORY_LABELS[c] : "All"}
            </button>
          ))}
        </div>
        {groups.length === 0 && <p className="py-8 text-center text-sm text-muted">No nodes match.</p>}
        {groups.map(({ c, nodes }) => (
          <section key={c} aria-label={CATEGORY_LABELS[c]}>
            <h2 className="mb-2 text-sm font-semibold uppercase tracking-wide text-muted">{CATEGORY_LABELS[c]}</h2>
            <ul className="grid gap-2 sm:grid-cols-2">
              {nodes.map((n) => (
                <li key={n.type} className="min-w-0">
                  <button onClick={() => setOpen(n)} className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3 text-left hover:bg-surface-2">
                    <span aria-hidden className="h-9 w-1.5 shrink-0 rounded-full" style={{ background: CATEGORY_COLORS[n.category] }} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-semibold">{n.name}</span>
                      <span className="block truncate text-xs text-muted">{n.description}</span>
                    </span>
                    <Icon name="chevron" size={18} className="text-muted" />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </PageBody>
      <Sheet open={open !== null} onClose={() => setOpen(null)} title={open?.name ?? ""}>
        {open && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm">
            <dt className="text-muted">Category</dt>
            <dd>{CATEGORY_LABELS[open.category]}</dd>
            <dt className="text-muted">Type</dt>
            <dd className="font-mono text-xs">{open.type}</dd>
            <dt className="text-muted">Does</dt>
            <dd>{open.description}</dd>
            <dt className="text-muted">Connects</dt>
            <dd>
              {open.inputs.length ? "1 input" : "No input (starts a run)"} ·{" "}
              {open.outputs.length === 0
                ? "no outputs"
                : open.outputs.length === 1
                  ? "1 output"
                  : `outputs: ${open.outputs.join(", ")}`}
            </dd>
            <dt className="text-muted">Settings</dt>
            <dd>{open.parameters.map((p) => p.label).join(", ") || "None"}</dd>
            {open.credentials.length > 0 && (
              <>
                <dt className="text-muted">Needs</dt>
                <dd>{[...new Set(open.credentials.flatMap((c) => c.types.map((t) => credTypes[t]?.name ?? t)))].join(" or ")}</dd>
              </>
            )}
            <dt className="text-muted">Runs</dt>
            <dd>From Phase {open.phase}. You can add and configure it on the canvas now.</dd>
          </dl>
        )}
      </Sheet>
    </>
  );
}
