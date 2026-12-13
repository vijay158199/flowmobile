import type { Metadata, Viewport } from "next";

import { AppProviders } from "@/components/pwa/AppProviders";
import { themeBootScript } from "@/lib/theme";

import "./globals.css";

export const metadata: Metadata = {
  title: { default: "FlowMobile", template: "%s · FlowMobile" },
  description: "Mobile-first AI workflow automation",
  applicationName: "FlowMobile",
  appleWebApp: { capable: true, title: "FlowMobile", statusBarStyle: "default" },
  formatDetection: { telephone: false },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f7f7f8",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // data-theme is set by the boot script before React hydrates, hence suppressHydrationWarning.
    <html lang="en" className="h-full antialiased" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeBootScript }} />
      </head>
      <body className="min-h-full">
        {children}
        <AppProviders />
      </body>
    </html>
  );
}
