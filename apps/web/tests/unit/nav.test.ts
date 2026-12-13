import { describe, expect, it } from "vitest";

import { BOTTOM_NAV, MORE_ITEMS, NAV, RAIL_GROUPS, isActive, isMoreActive } from "@/components/layout/nav-items";
import { registry } from "@/lib/nodes/registry";

const NODES = registry().nodes;

describe("navigation", () => {
  it("reaches all ten screens on phones (bottom bar + More) and on desktop (rail)", () => {
    const phone = new Set([...BOTTOM_NAV, ...MORE_ITEMS].map((i) => i.href));
    const desktop = new Set(RAIL_GROUPS.flatMap((g) => g.items).map((i) => i.href));
    const all = Object.values(NAV).map((i) => i.href);
    // The tenth screen, the builder, opens from a workflow.
    expect(all).toHaveLength(9);
    for (const href of all) {
      expect(phone.has(href)).toBe(true);
      expect(desktop.has(href)).toBe(true);
    }
    expect(BOTTOM_NAV.length + 1).toBeLessThanOrEqual(5);
  });

  it("matches active routes", () => {
    expect(isActive("/", "/")).toBe(true);
    expect(isActive("/workflows", "/")).toBe(false);
    expect(isActive("/workflows/abc", "/workflows")).toBe(true);
    expect(isActive("/workflowsx", "/workflows")).toBe(false);
    expect(isMoreActive("/credentials")).toBe(true);
    expect(isMoreActive("/workflows")).toBe(false);
  });
});

describe("node catalogue", () => {
  it("lists all 41 requested nodes with unique types", () => {
    expect(NODES).toHaveLength(41);
    expect(new Set(NODES.map((n) => n.type)).size).toBe(41);
    const counts = NODES.reduce<Record<string, number>>((a, n) => ({ ...a, [n.category]: (a[n.category] ?? 0) + 1 }), {});
    expect(counts).toEqual({ trigger: 5, ai: 9, data: 8, logic: 7, integration: 7, output: 5 });
  });
});
