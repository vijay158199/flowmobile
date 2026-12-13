"use client";

import { Icon, type IconName } from "@/components/ui/icons";

export interface BarAction {
  label: string;
  icon: IconName;
  run: () => void;
  danger?: boolean;
}

/** Actions for the selected nodes, docked at the bottom where thumbs reach. */
export function SelectionBar({
  count,
  actions,
}: {
  count: number;
  actions: BarAction[];
}) {
  return (
    <div
      role="toolbar"
      aria-label="Selected nodes"
      className="pointer-events-auto mx-auto flex w-full max-w-xl animate-fade-in items-center gap-1 rounded-2xl border border-border bg-surface p-1 shadow-xl"
    >
      <span className="shrink-0 px-2 text-xs font-semibold text-muted">
        {count} selected
      </span>
      {/* ml-auto (not justify-end) so an overflowing bar scrolls instead of clipping its first actions */}
      <div className="flex min-w-0 flex-1 overflow-x-auto">
        <div className="ml-auto flex gap-0.5">
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={a.run}
              className={`flex min-h-12 min-w-12 shrink-0 flex-col items-center justify-center rounded-xl px-1.5 text-[11px] hover:bg-surface-2 ${a.danger ? "text-danger" : ""}`}
            >
              <Icon name={a.icon} size={20} />
              {a.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
