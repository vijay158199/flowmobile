import type { Metadata } from "next";
import Link from "next/link";

import { MORE_ITEMS } from "@/components/layout/nav-items";
import { PageBody, PageHeader } from "@/components/layout/PageHeader";
import { Icon } from "@/components/ui/icons";

export const metadata: Metadata = { title: "More" };

export default function MorePage() {
  return (
    <>
      <PageHeader title="More" />
      <PageBody>
        <ul className="overflow-hidden rounded-2xl border border-border bg-surface">
          {MORE_ITEMS.map((item, i) => (
            <li key={item.href} className={i ? "border-t border-border" : ""}>
              <Link href={item.href} className="flex min-h-16 items-center gap-3 px-4 py-3 hover:bg-surface-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon name={item.icon} size={22} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{item.label}</span>
                  <span className="block truncate text-xs text-muted">{item.description}</span>
                </span>
                <Icon name="chevron" size={18} className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      </PageBody>
    </>
  );
}
