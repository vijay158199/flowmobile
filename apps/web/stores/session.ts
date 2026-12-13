"use client";

import { create } from "zustand";

import {
  ApiError,
  authApi,
  refreshSession,
  setAccessToken,
  subscribeSession,
} from "@/lib/api/client";
import type { AuthResponse, User } from "@/lib/api/types";
import { clearSyncedDrafts } from "@/lib/offline/db";

type Status = "loading" | "authenticated" | "anonymous" | "offline" | "unavailable";

// Non-secret profile kept so the app shell opens offline. No tokens are ever stored.
const PROFILE_KEY = "fm.profile";

function saveProfile(user: User | null) {
  try {
    if (user) localStorage.setItem(PROFILE_KEY, JSON.stringify(user));
    else localStorage.removeItem(PROFILE_KEY);
  } catch {
    /* storage unavailable: offline shell simply won't open */
  }
}

function loadProfile(): User | null {
  try {
    const raw = localStorage.getItem(PROFILE_KEY);
    return raw ? (JSON.parse(raw) as User) : null;
  } catch {
    return null;
  }
}

interface SessionState {
  status: Status;
  user: User | null;
  /** True when the shell is shown from the saved profile because the server is unreachable. */
  offlineSession: boolean;
  error: string | null;
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name: string) => Promise<void>;
  logout: () => Promise<void>;
}

export const useSession = create<SessionState>((set, get) => {
  const apply = (auth: AuthResponse | null) => {
    if (auth) {
      setAccessToken(auth.access_token);
      saveProfile(auth.user);
      set({ status: "authenticated", user: auth.user, offlineSession: false, error: null });
    } else {
      setAccessToken(null);
      saveProfile(null);
      set({ status: "anonymous", user: null, offlineSession: false });
    }
  };
  subscribeSession(apply);

  return {
    status: "loading",
    user: null,
    offlineSession: false,
    error: null,
    async bootstrap() {
      const { status, offlineSession } = get();
      if (status === "authenticated" && !offlineSession) return;
      if (status !== "authenticated") set({ status: "loading", error: null });
      try {
        apply(await refreshSession());
      } catch (e) {
        if (e instanceof ApiError && e.status === 0) {
          const profile = loadProfile();
          if (profile) set({ status: "authenticated", user: profile, offlineSession: true });
          else set({ status: "offline" });
        } else {
          set({ status: "unavailable", error: e instanceof Error ? e.message : String(e) });
        }
      }
    },
    async login(email, password) {
      apply(await authApi.login(email, password));
    },
    async register(email, password, name) {
      apply(await authApi.register(email, password, name));
    },
    async logout() {
      try {
        await authApi.logout();
      } finally {
        apply(null);
        await clearSyncedDrafts().catch(() => undefined);
      }
    },
  };
});
