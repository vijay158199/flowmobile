"use client";

import { useEffect, useState } from "react";

import { Card } from "@/components/ui/Card";
import { ApiError, api } from "@/lib/api/client";
import type { HealthResponse } from "@/lib/api/types";

const LABELS: Record<string, string> = { database: "Database", redis: "Queue (Redis)" };

interface Result {
  health: HealthResponse | null;
  error: string | null;
}

async function fetchHealth(): Promise<Result> {
  try {
    return { health: await api<HealthResponse>("/api/health/ready"), error: null };
  } catch (e) {
    // A 503 still carries the per-dependency checks, so show which part is down.
    const body = e instanceof ApiError ? (e.details as HealthResponse | undefined) : undefined;
    return {
      health: body?.checks ? body : null,
      error: e instanceof ApiError ? e.message : "Unavailable",
    };
  }
}

/** Live readiness of the backend, read from /api/health/ready. */
export function SystemStatus() {
  const [result, setResult] = useState<Result | null>(null);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let alive = true;
    fetchHealth().then((r) => {
      if (!alive) return;
      setResult(r);
      setChecking(false);
    });
    return () => {
      alive = false;
    };
  }, []);

  function recheck() {
    setChecking(true);
    fetchHealth().then((r) => {
      setResult(r);
      setChecking(false);
    });
  }

  const health = result?.health;
  const error = result?.error;
  return (
    <Card>
      <div className="flex items-center justify-between">
        <h2 className="font-semibold">Server status</h2>
        <button
          onClick={recheck}
          disabled={checking}
          className="min-h-11 rounded-lg px-3 text-sm font-medium text-primary disabled:opacity-50"
        >
          {checking ? "Checking…" : "Refresh"}
        </button>
      </div>
      <ul className="mt-2 flex flex-col gap-2">
        {health
          ? Object.entries(health.checks).map(([name, value]) => (
              <li key={name} className="flex items-center justify-between text-sm">
                <span>{LABELS[name] ?? name}</span>
                <span className={value === "ok" ? "text-success" : "text-danger"}>
                  {value === "ok" ? "Healthy" : "Unavailable"}
                </span>
              </li>
            ))
          : !error && <li className="text-sm text-muted">Checking…</li>}
      </ul>
      {error && !health && <p className="mt-2 text-sm text-danger">{error}</p>}
    </Card>
  );
}
