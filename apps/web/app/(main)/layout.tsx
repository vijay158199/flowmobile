import type { ReactNode } from "react";

import { AuthGuard } from "@/components/auth/AuthGuard";
import { AppShell } from "@/components/layout/AppShell";

// Signed-in screens render after the client restores the session from the refresh cookie, so
// their content cannot be part of the prerendered shell. Opt out of instant-nav validation.
export const instant = false;

export default function MainLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGuard>
      <AppShell>{children}</AppShell>
    </AuthGuard>
  );
}
