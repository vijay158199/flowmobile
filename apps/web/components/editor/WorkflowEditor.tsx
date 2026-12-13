"use client";

import { ReactFlowProvider } from "@xyflow/react";
import Link from "next/link";

import { Button } from "@/components/ui/Button";
import { Icon } from "@/components/ui/icons";
import { useSession } from "@/stores/session";

import { EditorCanvas } from "./EditorCanvas";
import { useDraftLoader } from "./useDraftLoader";

/** Loads the right copy of a workflow (device or server) and mounts the canvas for it. */
export function WorkflowEditor({ workflowId }: { workflowId: string | null }) {
  const user = useSession((s) => s.user);
  const role = user?.workspaces[0]?.role;
  const readOnly = !(role === "owner" || role === "editor");
  const { state, reload } = useDraftLoader(workflowId, user?.id);

  if (!workflowId || state.status === "error") {
    return (
      <>
        <header className="flex items-center gap-2 border-b border-border bg-surface px-1 pb-1 pt-[calc(env(safe-area-inset-top)+0.25rem)]">
          <Link href="/workflows" aria-label="Back to workflows" className="flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2">
            <Icon name="back" />
          </Link>
          <h1 className="text-base font-semibold">Workflow</h1>
        </header>
        <main className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
          <p role="alert" className="max-w-sm text-sm text-muted">
            {!workflowId ? "No workflow was chosen." : state.status === "error" ? state.message : ""}
          </p>
          {workflowId && (
            <div className="w-40">
              <Button variant="secondary" onClick={reload}>
                Try again
              </Button>
            </div>
          )}
        </main>
      </>
    );
  }

  if (state.status === "loading") {
    return (
      <div role="status" aria-label="Loading workflow" className="flex flex-1 items-center justify-center">
        <span className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  return (
    <ReactFlowProvider>
      {/* key: a reload remounts the canvas with fresh state and history */}
      <EditorCanvas key={`${state.draft.workflowId}:${state.draft.baseRev}:${state.source}`} draft={state.draft} readOnly={readOnly} />
    </ReactFlowProvider>
  );
}
