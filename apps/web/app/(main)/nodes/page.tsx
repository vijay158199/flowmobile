"use client";

import { useMemo, useState } from "react";

import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { Icon } from "@/components/ui/icons";
import { Sheet } from "@/components/ui/Sheet";
import { CATEGORY_LABELS, NODES, type CatalogNode, type NodeCategory } from "@/lib/catalog";

const CATS = Object.keys(CATEGORY_LABELS) as NodeCategory[];

export default function NodeLibraryPage() {
  const [query, setQuery] = useState("");
  const [cat, setCat] = useState<NodeCategory | null>(null);
  const [open, setOpen] = useState<CatalogNode | null>(null);

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const hits = NODES.filter(
      (n) => (!cat || n.category === cat) && (!q || `${n.name} ${n.description}`.toLowerCase().includes(q)),
    );
    return CATS.map((c) => ({ c, nodes: hits.filter((n) => n.category === c) })).filter((g) => g.nodes.length);
  }, [query, cat]);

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
            <dt className="text-muted">Available</dt>
            <dd>Phase {open.phase}. Added to workflows from the builder&apos;s node drawer.</dd>
          </dl>
        )}
      </Sheet>
    </>
  );
}
