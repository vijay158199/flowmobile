"use client";

import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";

import { useSession } from "@/stores/session";

export function AuthGuard({ children }: { children: ReactNode }) {
  const router = useRouter();
  const status = useSession((s) => s.status);
  const bootstrap = useSession((s) => s.bootstrap);
  const error = useSession((s) => s.error);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (status === "anonymous") router.replace("/login");
  }, [status, router]);

  if (status === "authenticated") return <>{children}</>;
  if (status === "offline" || status === "unavailable") {
    return (
      <div role="status" className="flex min-h-dvh flex-col items-center justify-center gap-3 p-6 text-center">
        <p className="text-lg font-semibold">
          {status === "offline" ? "You\u2019re offline" : "Can\u2019t reach FlowMobile right now"}
        </p>
        <p className="max-w-xs text-sm text-muted">
          {status === "offline" ? "Signing in needs a connection. Reconnect and try again." : error}
        </p>
        <button onClick={() => void bootstrap()} className="min-h-12 rounded-xl bg-primary px-5 font-semibold text-primary-contrast">
          Try again
        </button>
      </div>
    );
  }
  return (
    <div role="status" aria-label="Loading" className="flex min-h-dvh items-center justify-center">
      <span className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
    </div>
  );
}
