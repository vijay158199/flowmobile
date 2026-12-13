import { defineConfig, devices } from "@playwright/test";

// Runs against a live stack (API + web). Locally: `docker compose up` then `pnpm test:e2e`.
const executablePath = process.env.PW_CHROMIUM_PATH || undefined;

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000",
    trace: "retain-on-failure",
    launchOptions: { executablePath },
  },
  projects: [
    // Pixel 7 is a typical Android viewport: 412 x 915 CSS px, touch, DPR 2.625.
    { name: "android", use: { ...devices["Pixel 7"], launchOptions: { executablePath } } },
    { name: "desktop", use: { viewport: { width: 1440, height: 900 } } },
  ],
});
