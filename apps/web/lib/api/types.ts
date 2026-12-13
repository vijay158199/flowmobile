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
