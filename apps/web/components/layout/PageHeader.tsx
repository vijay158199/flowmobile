import Link from "next/link";
import type { ReactNode } from "react";

import { Icon } from "@/components/ui/icons";

export function PageHeader({
  title,
  subtitle,
  action,
  backHref,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  backHref?: string;
}) {
  return (
    <header className="sticky top-0 z-10 border-b border-border bg-bg/90 px-5 pb-3 pt-[calc(env(safe-area-inset-top)+1rem)] backdrop-blur md:px-8">
      <div className="mx-auto flex w-full max-w-3xl items-center gap-2">
        {backHref && (
          <Link href={backHref} aria-label="Back" className="-ml-2 flex h-11 w-11 items-center justify-center rounded-full hover:bg-surface-2">
            <Icon name="back" />
          </Link>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-2xl font-bold">{title}</h1>
          {subtitle && <p className="mt-0.5 truncate text-sm text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
    </header>
  );
}

export function PageBody({ children }: { children: ReactNode }) {
  return <main className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-5 md:p-8">{children}</main>;
}
