"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

import { Icon, type IconName } from "@/components/ui/icons";

export interface MenuItem {
  label: string;
  icon: IconName;
  run: () => void;
  danger?: boolean;
  disabled?: boolean;
}

/** Floating menu opened by long-press (touch) or right-click (mouse), kept inside the screen. */
export function ContextMenu({
  x,
  y,
  title,
  items,
  onClose,
}: {
  x: number;
  y: number;
  title?: string;
  items: MenuItem[];
  onClose: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ left: x, top: y });

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const pad = 8;
    // Measured after first paint, so the clamp has to happen in a layout effect.
    setPos({
      left: Math.max(pad, Math.min(x, window.innerWidth - width - pad)),
      top: Math.max(pad, Math.min(y, window.innerHeight - height - pad)),
    });
    el.querySelector<HTMLButtonElement>("button:not(:disabled)")?.focus();
  }, [x, y]);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    // Defer so the pointerup that opened the menu doesn't close it.
    const t = setTimeout(() => document.addEventListener("pointerdown", onDown), 0);
    document.addEventListener("keydown", onKey);
    return () => {
      clearTimeout(t);
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  return (
    <div
      ref={ref}
      role="menu"
      aria-label={title ?? "Actions"}
      style={{ left: pos.left, top: pos.top }}
      className="fixed z-40 w-56 animate-fade-in overflow-hidden rounded-2xl border border-border bg-surface py-1 shadow-xl"
      onContextMenu={(e) => e.preventDefault()}
    >
      {title && <div className="truncate px-4 pb-1 pt-2 text-xs font-semibold text-muted">{title}</div>}
      {items.map((it) => (
        <button
          key={it.label}
          role="menuitem"
          type="button"
          disabled={it.disabled}
          onClick={() => {
            onClose();
            it.run();
          }}
          className={`flex min-h-12 w-full items-center gap-3 px-4 text-left text-sm hover:bg-surface-2 focus:bg-surface-2 focus:outline-none disabled:opacity-40 ${
            it.danger ? "text-danger" : ""
          }`}
        >
          <Icon name={it.icon} size={18} />
          {it.label}
        </button>
      ))}
    </div>
  );
}
