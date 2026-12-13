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

type Status = "loading" | "authenticated" | "anonymous" | "offline" | "unavailable";

interface SessionState {
  status: Status;
  user: User | null;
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
      set({ status: "authenticated", user: auth.user });
    } else {
      setAccessToken(null);
      set({ status: "anonymous", user: null });
    }
  };
  subscribeSession(apply);

  return {
    status: "loading",
    user: null,
    error: null,
    async bootstrap() {
      if (get().status === "authenticated") return;
      set({ status: "loading", error: null });
      try {
        apply(await refreshSession());
      } catch (e) {
        if (e instanceof ApiError && e.status === 0) set({ status: "offline" });
        else set({ status: "unavailable", error: e instanceof Error ? e.message : String(e) });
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
      }
    },
  };
});
