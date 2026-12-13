import type { ExecutionStatus } from "@/lib/api/types";

const STYLE: Record<ExecutionStatus, { label: string; cls: string }> = {
  queued: { label: "Queued", cls: "bg-surface-2 text-muted" },
  running: { label: "Running", cls: "bg-primary/12 text-primary" },
  succeeded: { label: "Succeeded", cls: "bg-success/12 text-success" },
  failed: { label: "Failed", cls: "bg-danger/12 text-danger" },
  cancelled: { label: "Cancelled", cls: "bg-surface-2 text-muted" },
  timed_out: { label: "Timed out", cls: "bg-warning/12 text-warning" },
};

export function StatusBadge({ status }: { status: ExecutionStatus }) {
  const s = STYLE[status];
  return <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${s.cls}`}>{s.label}</span>;
}

export const STATUS_LABELS = Object.fromEntries(
  Object.entries(STYLE).map(([k, v]) => [k, v.label]),
) as Record<ExecutionStatus, string>;
