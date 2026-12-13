import type { ReactNode } from "react";

import { AuthGuard } from "@/components/auth/AuthGuard";
import { NetworkBanner } from "@/components/layout/NetworkBanner";

// Full-screen editor: no bottom navigation, so the canvas gets the whole screen (Phase 3).
export const instant = false;

export default function EditorLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <div className="flex h-dvh flex-col">
        <NetworkBanner />
        {children}
      </div>
    </AuthGuard>
  );
}
