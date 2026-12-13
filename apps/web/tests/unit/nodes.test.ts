import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { nodeSpec, registry } from "@/lib/nodes/registry";
import { defaultParameters, validateNode, type Issue } from "@/lib/nodes/validate";

interface Case {
  name: string;
  type: string;
  parameters: Record<string, unknown>;
  credentials: Record<string, string>;
  issues: Issue[];
}

// The same cases the Python engine runs, so the editor's inline errors match the server.
const cases: Case[] = JSON.parse(
  readFileSync(resolve(process.cwd(), "../../packages/engine/tests/fixtures/param_cases.json"), "utf8"),
);

describe("node registry", () => {
  it("bundles all 41 node types", () => {
    expect(registry().nodes).toHaveLength(41);
    expect(nodeSpec("logic.if")?.outputs).toEqual(["true", "false"]);
  });

  it("defaults never break a rule (only required values are missing)", () => {
    for (const spec of registry().nodes) {
      const issues = validateNode(spec, defaultParameters(spec), {});
      expect(issues.filter((i) => i.message !== "Required" && i.message !== "Choose a credential"), spec.type).toEqual([]);
    }
  });
});

describe("shared validation cases", () => {
  it.each(cases.map((c) => [c.name, c] as const))("%s", (_, c) => {
    expect(validateNode(nodeSpec(c.type)!, c.parameters, c.credentials)).toEqual(c.issues);
  });
});
