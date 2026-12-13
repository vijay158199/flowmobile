"use client";

import type { ReactNode } from "react";

import type { ApiError } from "@/lib/api/client";

import { Button } from "./Button";

/** Shared loading and error handling for screens backed by useApi. */
export function QueryState({
  loading,
  error,
  reload,
  children,
}: {
  loading: boolean;
  error: ApiError | null;
  reload: () => void;
  children: ReactNode;
}) {
  if (loading) {
    return (
      <div role="status" aria-label="Loading" className="flex flex-col gap-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-16 animate-pulse rounded-2xl bg-surface-2" />
        ))}
      </div>
    );
  }
  if (error) {
    const offline = error.status === 0;
    return (
      <div className="flex flex-col items-center gap-3 rounded-2xl border border-border bg-surface px-6 py-8 text-center">
        <p className="font-semibold">{offline ? "You’re offline" : "Couldn’t load this"}</p>
        <p className="text-sm text-muted">
          {offline ? "This screen needs the server. It will load when you reconnect." : error.message}
        </p>
        <div className="w-full max-w-40">
          <Button variant="secondary" onClick={reload}>
            Try again
          </Button>
        </div>
      </div>
    );
  }
  return <>{children}</>;
}
