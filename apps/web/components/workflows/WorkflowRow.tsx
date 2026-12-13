"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Icon } from "@/components/ui/icons";
import type { Workflow } from "@/lib/api/types";
import { timeAgo } from "@/lib/format";
import { editorHref } from "@/lib/workflow/routes";

export function WorkflowRow({
  workflow,
  onRename,
  onDelete,
}: {
  workflow: Workflow;
  onRename?: (wf: Workflow) => void;
  onDelete?: (wf: Workflow) => void;
}) {
  const [menu, setMenu] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menu) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setMenu(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [menu]);

  return (
    <li className="relative flex items-center rounded-2xl border border-border bg-surface">
      <Link href={editorHref(workflow.id)} className="flex min-h-16 min-w-0 flex-1 items-center gap-3 px-4 py-3">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon name="workflows" size={22} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-semibold">{workflow.name}</span>
          <span className="block truncate text-xs text-muted">
            {workflow.node_count} {workflow.node_count === 1 ? "node" : "nodes"} · edited {timeAgo(workflow.updated_at)}
            {workflow.is_active && " · active"}
          </span>
        </span>
      </Link>
      {(onRename || onDelete) && (
        <div ref={ref} className="relative pr-1">
          <button
            type="button"
            aria-label={`Actions for ${workflow.name}`}
            aria-haspopup="menu"
            aria-expanded={menu}
            onClick={() => setMenu((m) => !m)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-surface-2"
          >
            <Icon name="dots" />
          </button>
          {menu && (
            <div role="menu" className="absolute right-1 top-12 z-20 w-44 animate-fade-in overflow-hidden rounded-xl border border-border bg-surface shadow-lg">
              {onRename && (
                <button role="menuitem" onClick={() => { setMenu(false); onRename(workflow); }} className="block min-h-11 w-full px-4 text-left text-sm hover:bg-surface-2">
                  Rename
                </button>
              )}
              {onDelete && (
                <button role="menuitem" onClick={() => { setMenu(false); onDelete(workflow); }} className="block min-h-11 w-full px-4 text-left text-sm text-danger hover:bg-surface-2">
                  Delete
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </li>
  );
}
