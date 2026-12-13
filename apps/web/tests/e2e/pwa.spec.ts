import { expect, test } from "@playwright/test";

import { navigateTo, registerNewUser } from "./helpers";

// The service worker is only registered in production builds (`next build`), which is what CI's
// Docker stack serves. Set E2E_DEV=1 when pointing the suite at `next dev`.
test.skip(process.env.E2E_DEV === "1", "PWA checks need a production build");

test("manifest meets Chrome's install criteria", async ({ request }) => {
  const res = await request.get("/manifest.webmanifest");
  expect(res.ok()).toBe(true);
  const m = await res.json();
  expect(m.name).toBe("FlowMobile");
  expect(m.display).toBe("standalone");
  expect(m.start_url).toBe("/");
  const sizes = m.icons.map((i: { sizes: string; purpose: string }) => `${i.sizes}:${i.purpose}`);
  expect(sizes).toEqual(expect.arrayContaining(["192x192:any", "512x512:any", "512x512:maskable"]));
  for (const icon of m.icons) {
    const r = await request.get(icon.src);
    expect(r.ok(), icon.src).toBe(true);
    expect(r.headers()["content-type"]).toContain("image/png");
  }
  const sw = await request.get("/sw.js");
  expect(sw.ok()).toBe(true);
  expect(sw.headers()["cache-control"]).toContain("no-cache");
});

test("service worker takes control and the signed-in app opens offline", async ({ page, context }, info) => {
  await registerNewUser(page, info);
  await navigateTo(page, info, "Workflows");
  await expect(page.getByRole("heading", { level: 1, name: "My Workflows" })).toBeVisible();

  // Wait until the worker controls the page and has cached what this page needs.
  await page.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.ready;
    return Boolean(reg.active) && navigator.serviceWorker.controller !== null;
  }, null, { timeout: 15_000 }).catch(async () => {
    // First load happens before the worker controls the page; a reload puts it in charge.
    await page.reload();
    await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15_000 });
  });
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "My Workflows" })).toBeVisible();
  await page.waitForTimeout(500); // let runtime caching of this load settle

  await context.setOffline(true);
  await page.reload();
  // Shell renders from cache with the saved profile, and the offline banner explains what works.
  await expect(page.getByRole("heading", { level: 1, name: "My Workflows" })).toBeVisible();
  await expect(page.getByText(/You're offline\. Saved screens still open/)).toBeVisible();
  await expect(page.getByText("This screen needs the server.")).toBeVisible();
  await page.screenshot({ path: `e2e-screenshots/${info.project.name}-offline.png`, fullPage: true });

  // A never-visited page falls back to the offline page instead of the browser error.
  await page.goto("/templates");
  await expect(page.getByRole("heading", { name: "You're offline" })).toBeVisible();

  // Back online: data loads again without signing in.
  await context.setOffline(false);
  await page.goto("/workflows");
  await expect(page.getByText("No workflows yet")).toBeVisible();
});
