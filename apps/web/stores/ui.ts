"use client";

import { create } from "zustand";

import { THEME_KEY, applyTheme, readThemePref, type ThemePref } from "@/lib/theme";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

interface Toast {
  id: number;
  message: string;
  action?: { label: string; run: () => void };
  persistent?: boolean;
}

interface UiState {
  theme: ThemePref;
  setTheme: (t: ThemePref) => void;

  online: boolean;
  setOnline: (v: boolean) => void;

  installEvent: BeforeInstallPromptEvent | null;
  installed: boolean;
  setInstallEvent: (e: BeforeInstallPromptEvent | null) => void;
  setInstalled: (v: boolean) => void;
  promptInstall: () => Promise<"accepted" | "dismissed" | "unavailable">;

  updateReady: (() => void) | null;
  setUpdateReady: (apply: (() => void) | null) => void;

  toasts: Toast[];
  toast: (t: Omit<Toast, "id">) => number;
  dismissToast: (id: number) => void;
}

let toastId = 0;

export const useUi = create<UiState>((set, get) => ({
  theme: "system",
  setTheme(t) {
    localStorage.setItem(THEME_KEY, t);
    applyTheme(t);
    set({ theme: t });
  },

  online: true,
  setOnline: (online) => set({ online }),

  installEvent: null,
  installed: false,
  setInstallEvent: (installEvent) => set({ installEvent }),
  setInstalled: (installed) => set({ installed, installEvent: installed ? null : get().installEvent }),
  async promptInstall() {
    const e = get().installEvent;
    if (!e) return "unavailable";
    await e.prompt();
    const { outcome } = await e.userChoice;
    set({ installEvent: null });
    return outcome;
  },

  updateReady: null,
  setUpdateReady: (updateReady) => set({ updateReady }),

  toasts: [],
  toast(t) {
    const id = ++toastId;
    set({ toasts: [...get().toasts, { ...t, id }] });
    if (!t.persistent) setTimeout(() => get().dismissToast(id), 4000);
    return id;
  },
  dismissToast: (id) => set({ toasts: get().toasts.filter((x) => x.id !== id) }),
}));

export function initThemeFromStorage() {
  const pref = readThemePref();
  useUi.setState({ theme: pref });
  return pref;
}

export type { BeforeInstallPromptEvent };
