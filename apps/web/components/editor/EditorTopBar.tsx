"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";

import { Icon, type IconName } from "@/components/ui/icons";

import type { SaveStatus } from "./useAutosave";

const STATUS: Record<SaveStatus, { text: string; tone: string; icon: IconName }> = {
  saved: { text: "Saved", tone: "text-muted", icon: "check" },
  saving: { text: "Saving…", tone: "text-muted", icon: "cloud" },
  local: { text: "Saved on this device", tone: "text-warning", icon: "offline" },
  conflict: { text: "Changed elsewhere", tone: "text-danger", icon: "alert" },
  error: { text: "Not saved to server", tone: "text-danger", icon: "alert" },
  readonly: { text: "View only", tone: "text-muted", icon: "check" },
};

export interface OverflowItem {
  label: string;
  icon: IconName;
  run: () => void;
  disabled?: boolean;
}

export function EditorTopBar({
  name,
  status,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onStatusClick,
  menu,
}: {
  name: string;
  status: SaveStatus;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  /** Tapping the status opens the conflict sheet or retries a failed save. */
  onStatusClick?: () => void;
  menu: OverflowItem[];
}) {
  const s = STATUS[status];
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const close = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open]);

  const statusEl = (
    <span className={`flex items-center gap-1 text-xs ${s.tone}`} data-testid="save-status" data-status={status}>
      <Icon name={s.icon} size={14} />
      {s.text}
    </span>
  );

  return (
    <header className="z-10 flex items-center gap-1 border-b border-border bg-surface px-1 pb-1 pt-[calc(env(safe-area-inset-top)+0.25rem)]">
      <Link href="/workflows" aria-label="Back to workflows" className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-2">
        <Icon name="back" />
      </Link>
      <div className="min-w-0 flex-1">
        <h1 className="truncate text-base font-semibold leading-tight">{name}</h1>
        {onStatusClick ? (
          <button type="button" onClick={onStatusClick} className="underline decoration-dotted underline-offset-2">
            {statusEl}
          </button>
        ) : (
          statusEl
        )}
      </div>
      {status !== "readonly" && (
        <>
          <IconButton icon="undo" label="Undo" onClick={onUndo} disabled={!canUndo} />
          <IconButton icon="redo" label="Redo" onClick={onRedo} disabled={!canRedo} />
        </>
      )}
      <div ref={ref} className="relative">
        <IconButton icon="dots" label="More actions" onClick={() => setOpen((o) => !o)} expanded={open} />
        {open && (
          <div role="menu" className="absolute right-1 top-12 z-30 w-56 animate-fade-in overflow-hidden rounded-2xl border border-border bg-surface py-1 shadow-xl">
            {menu.map((m) => (
              <button
                key={m.label}
                role="menuitem"
                type="button"
                disabled={m.disabled}
                onClick={() => {
                  setOpen(false);
                  m.run();
                }}
                className="flex min-h-12 w-full items-center gap-3 px-4 text-left text-sm hover:bg-surface-2 disabled:opacity-40"
              >
                <Icon name={m.icon} size={18} />
                {m.label}
              </button>
            ))}
          </div>
        )}
      </div>
    </header>
  );
}

function IconButton({
  icon,
  label,
  onClick,
  disabled,
  expanded,
}: {
  icon: IconName;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  expanded?: boolean;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      aria-haspopup={expanded !== undefined ? "menu" : undefined}
      aria-expanded={expanded}
      className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-surface-2 disabled:opacity-35 disabled:hover:bg-transparent"
    >
      <Icon name={icon} size={20} />
    </button>
  );
}
