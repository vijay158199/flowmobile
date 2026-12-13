import { StatusBadge } from "@/components/ui/StatusBadge";
import type { Execution } from "@/lib/api/types";
import { duration, timeAgo } from "@/lib/format";

export function ExecutionRow({ execution }: { execution: Execution }) {
  const took = duration(execution.started_at, execution.finished_at);
  return (
    <li className="flex min-h-16 items-center gap-3 rounded-2xl border border-border bg-surface px-4 py-3">
      <span className="min-w-0 flex-1">
        <span className="block truncate font-semibold">{execution.workflow_name}</span>
        <span className="block truncate text-xs text-muted">
          {execution.mode} · {timeAgo(execution.created_at)}
          {took && ` · ${took}`}
        </span>
      </span>
      <StatusBadge status={execution.status} />
    </li>
  );
}
