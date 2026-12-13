/**
 * The node and credential type registry. The app ships with a copy generated from the server's
 * registry (lib/generated/registry.json, checked in CI) so the canvas and forms work offline.
 * When signed in and online it asks GET /api/node-types and, if the server has a newer version
 * (a deploy changed a node), switches to it and keeps it for next time.
 */
import { create } from "zustand";

import bundled from "@/lib/generated/registry.json";

import type { CredentialType, NodeCategory, NodeSpec, Registry } from "./types";

const CACHE_KEY = "fm.registry";
export const BUNDLED_VERSION = (bundled as Registry).version;

export const CATEGORY_LABELS: Record<NodeCategory, string> = {
  trigger: "Triggers",
  ai: "AI",
  data: "Data",
  logic: "Logic",
  integration: "Integrations",
  output: "Output",
};
export const CATEGORY_ORDER = Object.keys(CATEGORY_LABELS) as NodeCategory[];

export const CATEGORY_COLORS: Record<NodeCategory, string> = {
  trigger: "#e0812b",
  ai: "#8b5cf6",
  data: "#0ea5a4",
  logic: "#3b82f6",
  integration: "#db2777",
  output: "#16a34a",
};

interface Indexed extends Registry {
  byType: Record<string, NodeSpec>;
  credentialTypeById: Record<string, CredentialType>;
}

function index(r: Registry): Indexed {
  return {
    ...r,
    byType: Object.fromEntries(r.nodes.map((n) => [n.type, n])),
    credentialTypeById: Object.fromEntries(r.credentialTypes.map((c) => [c.type, c])),
  };
}

function initial(): Indexed {
  if (typeof localStorage !== "undefined") {
    try {
      const raw = localStorage.getItem(CACHE_KEY);
      if (raw) {
        // Only trust a server copy fetched while running this same app build; after an app update
        // the bundled copy is newer than anything cached by the old one.
        const cached = JSON.parse(raw) as Registry & { forBundle?: string };
        if (cached.forBundle === BUNDLED_VERSION && Array.isArray(cached.nodes)) return index(cached);
      }
    } catch {
      /* fall back to the bundled copy */
    }
  }
  return index(bundled as Registry);
}

export const useRegistry = create<{ registry: Indexed; set: (r: Registry) => void }>((set) => ({
  registry: initial(),
  set: (r) => {
    try {
      localStorage.setItem(CACHE_KEY, JSON.stringify({ ...r, forBundle: BUNDLED_VERSION }));
    } catch {
      /* storage full: keep using it for this session */
    }
    set({ registry: index(r) });
  },
}));

/** Current registry outside React (pure helpers such as connection rules). */
export const registry = () => useRegistry.getState().registry;
export const nodeSpec = (type: string): NodeSpec | undefined => registry().byType[type];

/** Refresh from the server when it has a different version. Safe to call often. */
export async function refreshRegistry(fetcher: (path: string) => Promise<Registry>) {
  try {
    const r = await fetcher("/api/node-types");
    if (r.version !== registry().version) useRegistry.getState().set(r);
  } catch {
    /* offline or signed out: keep what we have */
  }
}

