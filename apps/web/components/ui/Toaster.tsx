"use client";

import { useUi } from "@/stores/ui";

export function Toaster() {
  const toasts = useUi((s) => s.toasts);
  const dismiss = useUi((s) => s.dismissToast);
  if (!toasts.length) return null;
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-[calc(5rem+env(safe-area-inset-bottom))] z-50 flex flex-col items-center gap-2 px-4 md:bottom-6"
    >
      {toasts.map((t) => (
        <div
          key={t.id}
          role="status"
          className="pointer-events-auto flex w-full max-w-md animate-toast-in items-center gap-3 rounded-2xl bg-text px-4 py-3 text-sm text-bg shadow-lg"
        >
          <span className="flex-1">{t.message}</span>
          {t.action && (
            <button
              onClick={() => {
                dismiss(t.id);
                t.action?.run();
              }}
              className="min-h-11 rounded-lg px-3 font-semibold text-primary-contrast bg-primary"
            >
              {t.action.label}
            </button>
          )}
          {!t.action && (
            <button onClick={() => dismiss(t.id)} aria-label="Dismiss" className="min-h-11 px-2 opacity-70">
              ✕
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
