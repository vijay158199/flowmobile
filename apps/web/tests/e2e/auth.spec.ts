import { expect, test } from "@playwright/test";

import { PASSWORD, expectNoHorizontalScroll, navigateTo, registerNewUser } from "./helpers";

test("signed-out visitors are sent to sign in", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);
  await expect(page.getByRole("heading", { name: "Sign in to FlowMobile" })).toBeVisible();
  await expectNoHorizontalScroll(page);
});

test("register, see live server status, sign out, sign back in", async ({ page }, info) => {
  const email = await registerNewUser(page, info);

  // Real readiness data from /api/health/ready, not a placeholder.
  await expect(page.getByText("Database").locator("..")).toContainText("Healthy");
  await expect(page.getByText("Queue (Redis)").locator("..")).toContainText("Healthy");
  await expectNoHorizontalScroll(page);
  await page.screenshot({ path: `e2e-screenshots/home-${info.project.name}.png`, fullPage: true });

  // Bottom nav on Android, side rail on desktop: exactly one is visible.
  await expect(page.getByRole("navigation", { name: "Main" }).filter({ visible: true })).toHaveCount(1);

  // A reload keeps the session (refresh cookie -> new access token).
  await page.reload();
  await expect(page.getByRole("heading", { name: "Hi, Vijay" })).toBeVisible();

  await navigateTo(page, info, "Settings");
  await expect(page.getByText(email)).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page).toHaveURL(/\/login$/);

  // After sign-out the old session cannot come back.
  await page.goto("/");
  await expect(page).toHaveURL(/\/login$/);

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("heading", { name: "Hi, Vijay" })).toBeVisible();
});

test("wrong password shows a clear error", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByLabel("Password").fill("wrong-password-1");
  await page.getByRole("button", { name: "Sign in" }).click();
  const alert = page.getByRole("alert").filter({ hasText: "incorrect" });
  await expect(alert).toHaveText("Email or password is incorrect");
});

test("touch targets on the sign-in form are at least 44px tall", async ({ page }) => {
  await page.goto("/login");
  for (const el of [page.getByLabel("Email"), page.getByRole("button", { name: "Sign in" })]) {
    const box = await el.boundingBox();
    expect(box?.height ?? 0).toBeGreaterThanOrEqual(44);
  }
});
