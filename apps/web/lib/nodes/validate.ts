/**
 * Parameter validation for one node. Same rules and messages as
 * packages/engine/engine/nodes/validate.py; both run packages/engine/tests/fixtures/param_cases.json.
 * Strings containing {{ expressions }} skip format checks: their value is only known at run time.
 */
import type { CredentialSlot, NodeSpec, Param, ShowIf } from "./types";

export interface Issue {
  path: string;
  message: string;
}

const UUID_RE = /^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$/;

type Values = Record<string, unknown>;

const isEmpty = (v: unknown) =>
  v === undefined ||
  v === null ||
  v === "" ||
  (Array.isArray(v) && v.length === 0) ||
  (typeof v === "object" && v !== null && !Array.isArray(v) && Object.keys(v).length === 0);

const isNumber = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const hasExpression = (v: unknown) => typeof v === "string" && v.includes("{{");
const isPlainObject = (v: unknown): v is Values => typeof v === "object" && v !== null && !Array.isArray(v);

// Deep equality good enough for option values (strings, numbers, booleans).
const includes = (list: unknown[], v: unknown) => list.some((x) => x === v);

export function isVisible(showIf: ShowIf | undefined, values: Values, params: Param[]): boolean {
  if (!showIf) return true;
  const ref = params.find((p) => p.key === showIf.field);
  if (ref && !isVisible(ref.showIf, values, params)) return false;
  const current = showIf.field in values ? values[showIf.field] : (ref?.default ?? null);
  if (showIf.in && !includes(showIf.in, current)) return false;
  if (showIf.notIn && includes(showIf.notIn, current)) return false;
  return true;
}

function count(p: Param, v: unknown[], path: string, out: Issue[]) {
  if (p.minItems != null && v.length < p.minItems) out.push({ path, message: `Add at least ${p.minItems}` });
  if (p.maxItems != null && v.length > p.maxItems) out.push({ path, message: `At most ${p.maxItems} allowed` });
}

function check(p: Param, v: unknown, path: string, out: Issue[]) {
  if (isEmpty(v)) {
    if (p.required) out.push({ path, message: "Required" });
    return;
  }
  switch (p.kind) {
    case "string":
    case "text":
    case "code": {
      if (typeof v !== "string") return void out.push({ path, message: "Must be text" });
      if (p.maxLength != null && [...v].length > p.maxLength)
        out.push({ path, message: `Must be at most ${p.maxLength} characters` });
      if (p.pattern && !(p.expressions && hasExpression(v)) && !new RegExp(p.pattern).test(v))
        out.push({ path, message: p.patternMessage ?? "Invalid format" });
      return;
    }
    case "number":
    case "integer": {
      if (p.expressions && hasExpression(v)) return;
      if (!isNumber(v)) return void out.push({ path, message: "Must be a number" });
      if (p.kind === "integer" && !Number.isInteger(v)) return void out.push({ path, message: "Must be a whole number" });
      if (p.min != null && v < p.min) out.push({ path, message: `Must be at least ${p.min}` });
      if (p.max != null && v > p.max) out.push({ path, message: `Must be at most ${p.max}` });
      return;
    }
    case "boolean":
      if (typeof v !== "boolean") out.push({ path, message: "Must be on or off" });
      return;
    case "select":
      if (!p.options.some((o) => o.value === v)) out.push({ path, message: "Choose one of the options" });
      return;
    case "multiselect": {
      const allowed = new Set(p.options.map((o) => o.value));
      if (!Array.isArray(v) || v.some((x) => !allowed.has(x as string)))
        out.push({ path, message: "Choose from the options" });
      return;
    }
    case "json":
      return;
    case "list":
      if (!Array.isArray(v) || v.some((x) => typeof x !== "string"))
        return void out.push({ path, message: "Must be a list of text values" });
      count(p, v, path, out);
      return;
    case "keyvalue": {
      if (
        !Array.isArray(v) ||
        v.some((r) => !isPlainObject(r) || typeof r.key !== "string" || typeof (r.value ?? "") !== "string")
      )
        return void out.push({ path, message: "Must be a list of name and value pairs" });
      v.forEach((r: Values, i) => {
        if (!(r.key as string).trim()) out.push({ path: `${path}[${i}].key`, message: "Every row needs a name" });
      });
      count(p, v, path, out);
      return;
    }
    case "collection":
      if (!Array.isArray(v) || v.some((r) => !isPlainObject(r))) return void out.push({ path, message: "Must be a list" });
      count(p, v, path, out);
      v.forEach((row: Values, i) => checkParams(p.fields, row, `${path}[${i}]`, out));
      return;
  }
}

function checkParams(params: Param[], values: Values, prefix: string, out: Issue[]) {
  for (const p of params) if (isVisible(p.showIf, values, params)) check(p, values[p.key], `${prefix}.${p.key}`, out);
}

export function visibleSlots(spec: NodeSpec, parameters: Values): CredentialSlot[] {
  return spec.credentials.filter((s) => isVisible(s.showIf, parameters, spec.parameters));
}

export function validateNode(spec: NodeSpec, parameters: Values = {}, credentials: Record<string, string> = {}): Issue[] {
  const out: Issue[] = [];
  checkParams(spec.parameters, parameters, "parameters", out);
  for (const slot of visibleSlots(spec, parameters)) {
    const id = credentials[slot.key];
    if (!id) {
      if (slot.required) out.push({ path: `credentials.${slot.key}`, message: "Choose a credential" });
    } else if (!UUID_RE.test(id)) out.push({ path: `credentials.${slot.key}`, message: "Choose a credential" });
  }
  return out;
}

export function defaultParameters(spec: NodeSpec): Values {
  const out: Values = {};
  for (const p of spec.parameters) if (p.default !== undefined && p.default !== null) out[p.key] = structuredClone(p.default);
  return out;
}

/** Issues keyed by path, for showing next to each field. */
export function issuesByPath(issues: Issue[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const i of issues) out[i.path] ??= i.message;
  return out;
}
