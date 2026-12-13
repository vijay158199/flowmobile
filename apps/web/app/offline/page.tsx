import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = { title: "Offline" };

/** Served by the service worker when a page was never visited and the network is down. */
export default function OfflinePage() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col items-center justify-center gap-4 p-6 text-center">
      <div aria-hidden className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-2xl font-bold text-primary-contrast">
        F
      </div>
      <h1 className="text-xl font-bold">You&apos;re offline</h1>
      <p className="text-sm text-muted">
        This screen hasn&apos;t been saved on this device yet. Screens you&apos;ve opened before still work
        offline. Workflows run on the server, so they need a connection.
      </p>
      <Link href="/" className="flex min-h-12 items-center rounded-xl bg-primary px-5 font-semibold text-primary-contrast">
        Go to Home
      </Link>
    </main>
  );
}
