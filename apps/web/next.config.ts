import type { NextConfig } from "next";

// In development the browser talks to Next on :3000 and Next forwards /api to FastAPI.
// In Docker, Caddy routes /api and /ws straight to the API, so no rewrite is needed.
const apiProxy = process.env.API_PROXY_URL;

const nextConfig: NextConfig = {
  output: "standalone",
  cacheComponents: true,
  partialPrefetching: true,
  poweredByHeader: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
  async redirects() {
    // Phase 2 links pointed at /workflows/<id>; the editor now lives on one cacheable route.
    return [{ source: "/workflows/:id([0-9a-fA-F-]{36})", destination: "/workflows/edit?id=:id", permanent: false }];
  },
  async rewrites() {
    return apiProxy ? [{ source: "/api/:path*", destination: `${apiProxy}/api/:path*` }] : [];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
      {
        // The browser must always check for a new worker, or updates never reach installed apps.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
};

export default nextConfig;
