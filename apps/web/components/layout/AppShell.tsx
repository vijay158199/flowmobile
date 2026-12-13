"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

import { Icon } from "@/components/ui/icons";

import { BOTTOM_NAV, RAIL_GROUPS, isActive, isMoreActive } from "./nav-items";
import { NetworkBanner } from "./NetworkBanner";

/** Bottom navigation on phones, a grouped side rail from the md breakpoint up. */
export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div className="flex min-h-dvh">
      <nav
        aria-label="Main"
        className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col gap-4 overflow-y-auto border-r border-border bg-surface p-4 md:flex"
      >
        <Link href="/" className="flex items-center gap-2 px-2 pt-1 text-lg font-bold">
          <span aria-hidden className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-contrast">F</span>
          FlowMobile
        </Link>
        {RAIL_GROUPS.map((g, i) => (
          <div key={i} className="flex flex-col gap-1">
            {g.title && <p className="px-3 pb-1 text-xs font-semibold uppercase tracking-wide text-muted">{g.title}</p>}
            {g.items.map((item) => {
              const active = isActive(pathname, item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={`flex min-h-11 items-center gap-3 rounded-xl px-3 font-medium transition-colors ${active ? "bg-primary/12 text-primary" : "text-muted hover:bg-surface-2 hover:text-text"}`}
                >
                  <Icon name={item.icon} size={22} />
                  {item.label}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      <div className="flex min-w-0 flex-1 flex-col pb-[calc(4.5rem+env(safe-area-inset-bottom))] md:pb-0">
        <NetworkBanner />
        <div key={pathname} className="flex flex-1 animate-page-in flex-col">
          {children}
        </div>
      </div>

      <nav
        aria-label="Main"
        className="fixed inset-x-0 bottom-0 z-20 flex border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      >
        {BOTTOM_NAV.map((item) => (
          <BottomLink key={item.href} href={item.href} label={item.label} icon={item.icon} active={isActive(pathname, item.href)} />
        ))}
        <BottomLink href="/more" label="More" icon="more" active={isMoreActive(pathname)} />
      </nav>
    </div>
  );
}

function BottomLink({ href, label, icon, active }: { href: string; label: string; icon: Parameters<typeof Icon>[0]["name"]; active: boolean }) {
  return (
    <Link
      href={href}
      aria-current={active ? "page" : undefined}
      className={`flex min-h-16 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors ${active ? "text-primary" : "text-muted"}`}
    >
      <span className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${active ? "bg-primary/12" : ""}`}>
        <Icon name={icon} size={22} />
      </span>
      {label}
    </Link>
  );
}
