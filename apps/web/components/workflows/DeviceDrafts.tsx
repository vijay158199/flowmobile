"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

import { Icon } from "@/components/ui/icons";
import { listDrafts, type LocalDraft } from "@/lib/offline/db";
import { onDraftsChanged } from "@/lib/offline/sync";
import { timeAgo } from "@/lib/format";
import { editorHref } from "@/lib/workflow/routes";
import { useSession } from "@/stores/session";

function label(d: LocalDraft) {
  if (d.conflict) return "Changed elsewhere, choose a version";
  if (d.error) return "Couldn't save to server";
  if (d.pendingCreate) return "New, not on the server yet";
  return "Edits not on the server yet";
}

/** Workflows with changes that only exist on this device. Hidden when everything is synced. */
export function DeviceDrafts() {
  const userId = useSession((s) => s.user?.id);
  const [drafts, setDrafts] = useState<LocalDraft[]>([]);

  useEffect(() => {
    if (!userId) return;
    let alive = true;
    const load = () =>
      listDrafts(userId)
        .then((all) => alive && setDrafts(all.filter((d) => d.dirty || d.pendingCreate || d.conflict || d.error)))
        .catch(() => undefined);
    void load();
    const off = onDraftsChanged(() => void load());
    return () => {
      alive = false;
      off();
    };
  }, [userId]);

  if (!drafts.length) return null;
  return (
    <section aria-labelledby="device-drafts" className="flex flex-col gap-2">
      <h2 id="device-drafts" className="text-sm font-semibold text-muted">
        On this device only
      </h2>
      <ul className="flex flex-col gap-2">
        {drafts.map((d) => (
          <li key={d.workflowId}>
            <Link
              href={editorHref(d.workflowId)}
              className="flex min-h-16 items-center gap-3 rounded-2xl border border-dashed border-warning/60 bg-surface px-4 py-3"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-warning/10 text-warning">
                <Icon name={d.conflict || d.error ? "alert" : "offline"} size={22} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-semibold">{d.name}</span>
                <span className="block truncate text-xs text-muted">
                  {label(d)} · {d.doc.nodes.length} {d.doc.nodes.length === 1 ? "node" : "nodes"} · edited{" "}
                  {timeAgo(new Date(d.updatedAt).toISOString())}
                </span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
