/**
 * Minimal API client.
 * - The access token lives only in memory (never localStorage), so a script injected into the page
 *   cannot read a long-lived credential.
 * - The refresh token is an httpOnly cookie on /api/auth that page JavaScript cannot see.
 * - On a 401 the client refreshes once, then retries the original request.
 */
import type { AuthResponse } from "./types";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: unknown,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

let accessToken: string | null = null;
let refreshInFlight: Promise<AuthResponse | null> | null = null;
let onSessionChange: ((auth: AuthResponse | null) => void) | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken() {
  return accessToken;
}

export function subscribeSession(cb: (auth: AuthResponse | null) => void) {
  onSessionChange = cb;
}

function messageFrom(body: unknown, status: number): string {
  if (body && typeof body === "object" && "detail" in body) {
    const detail = (body as { detail: unknown }).detail;
    if (typeof detail === "string") return detail;
    // FastAPI validation errors: [{loc, msg, ...}]
    if (Array.isArray(detail) && detail[0]?.msg) {
      return detail
        .map((d: { msg: string }) => d.msg.replace(/^Value error, /, ""))
        .join(". ");
    }
  }
  if (status === 0) return "Can't reach the server. Check your connection.";
  return `Request failed (${status})`;
}

async function raw(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  if (accessToken) headers.set("Authorization", `Bearer ${accessToken}`);
  try {
    return await fetch(path, { ...init, headers, credentials: "same-origin" });
  } catch {
    throw new ApiError(0, messageFrom(null, 0));
  }
}

async function parse<T>(res: Response): Promise<T> {
  if (res.status === 204) return undefined as T;
  const body = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, messageFrom(body, res.status), body);
  return body as T;
}

/** Exchange the refresh cookie for a new access token. Concurrent callers share one request. */
export function refreshSession(): Promise<AuthResponse | null> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      try {
        const res = await fetch("/api/auth/refresh", { method: "POST", credentials: "same-origin" });
        if (res.status === 401) {
          setAccessToken(null);
          onSessionChange?.(null);
          return null;
        }
        if (!res.ok) {
          // 429 or 5xx: the session may still be valid, so don't sign the user out.
          throw new ApiError(res.status, messageFrom(await res.json().catch(() => null), res.status));
        }
        const auth = (await res.json()) as AuthResponse;
        setAccessToken(auth.access_token);
        onSessionChange?.(auth);
        return auth;
      } catch (e) {
        if (e instanceof ApiError) throw e;
        // Network failure: keep whatever session state we have; the caller decides what to show.
        throw new ApiError(0, messageFrom(null, 0));
      } finally {
        refreshInFlight = null;
      }
    })();
  }
  return refreshInFlight;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res = await raw(path, init);
  if (res.status === 401 && accessToken !== null && !path.startsWith("/api/auth/")) {
    const auth = await refreshSession();
    if (auth) res = await raw(path, init);
  }
  return parse<T>(res);
}

export const authApi = {
  login: (email: string, password: string) =>
    api<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),
  register: (email: string, password: string, display_name: string) =>
    api<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, display_name }),
    }),
  logout: () => api<void>("/api/auth/logout", { method: "POST" }),
};
