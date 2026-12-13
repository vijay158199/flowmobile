// Mirrors apps/api/app/schemas/auth.py. Phase 5 replaces this with types generated from OpenAPI.
export interface Workspace {
  id: string;
  name: string;
  role: "owner" | "editor" | "runner" | "viewer";
}

export interface User {
  id: string;
  email: string;
  display_name: string;
  workspaces: Workspace[];
}

export interface AuthResponse {
  access_token: string;
  token_type: "bearer";
  expires_in: number;
  user: User;
}

export interface HealthResponse {
  status: "ok" | "degraded";
  checks: Record<string, string>;
}

export interface Page<T> {
  items: T[];
  total: number;
}

export interface Workflow {
  id: string;
  name: string;
  description: string;
  tags: string[];
  is_active: boolean;
  node_count: number;
  created_at: string;
  updated_at: string;
}

export type ExecutionStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled" | "timed_out";

export interface Execution {
  id: string;
  workflow_id: string;
  workflow_name: string;
  mode: string;
  status: ExecutionStatus;
  created_at: string;
  started_at: string | null;
  finished_at: string | null;
}

export interface Credential {
  id: string;
  name: string;
  type: string;
  last_used_at: string | null;
  created_at: string;
}

export interface Agent {
  id: string;
  name: string;
  model: { provider?: string; name?: string };
  max_iterations: number;
  created_at: string;
  updated_at: string;
}

export interface Template {
  id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  required_credentials: string[];
}

export interface Dashboard {
  workflows: number;
  active_workflows: number;
  credentials: number;
  agents: number;
  executions_7d: number;
  executions_by_status_7d: Partial<Record<ExecutionStatus, number>>;
  recent_workflows: Workflow[];
  recent_executions: Execution[];
}

export interface CredentialDetail extends Credential {
  updated_at: string;
  /** Non-secret field values, for editing. */
  public: Record<string, string | number>;
  /** Secret fields that have a stored value (the values themselves are never sent). */
  secrets_set: string[];
}
