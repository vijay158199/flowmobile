// Mirrors packages/engine/engine/nodes/spec.py and engine/credentials.py (camelCase on the wire).
export type NodeCategory = "trigger" | "ai" | "data" | "logic" | "integration" | "output";

export type ParamKind =
  | "string"
  | "text"
  | "number"
  | "integer"
  | "boolean"
  | "select"
  | "multiselect"
  | "json"
  | "code"
  | "keyvalue"
  | "list"
  | "collection";

export interface Option {
  value: string;
  label: string;
}

export interface ShowIf {
  field: string;
  in?: unknown[];
  notIn?: unknown[];
}

export interface Param {
  key: string;
  label: string;
  kind: ParamKind;
  required: boolean;
  default?: unknown;
  help: string;
  placeholder: string;
  options: Option[];
  min?: number;
  max?: number;
  maxLength?: number;
  pattern?: string;
  patternMessage?: string;
  language?: "python" | "javascript" | "sql" | "json";
  expressions: boolean;
  showIf?: ShowIf;
  fields: Param[];
  minItems?: number;
  maxItems?: number;
}

export interface CredentialSlot {
  key: string;
  label: string;
  types: string[];
  required: boolean;
  showIf?: ShowIf;
}

export interface NodeSpec {
  type: string;
  typeVersion: number;
  name: string;
  category: NodeCategory;
  description: string;
  phase: number;
  inputs: string[];
  outputs: string[];
  parameters: Param[];
  credentials: CredentialSlot[];
  defaultTimeoutSeconds?: number;
  defaultMaxAttempts: number;
}

export interface CredentialField {
  key: string;
  label: string;
  kind: "string" | "secret" | "integer" | "select" | "secret_text";
  required: boolean;
  default?: string | number;
  placeholder: string;
  help: string;
  options: Option[];
  pattern?: string;
  patternMessage?: string;
}

export interface CredentialType {
  type: string;
  name: string;
  fields: CredentialField[];
  creatable: boolean;
  unavailableReason: string;
  docsUrl: string;
}

export interface Registry {
  version: string;
  nodes: NodeSpec[];
  credentialTypes: CredentialType[];
}
