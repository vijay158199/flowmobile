import { expect, test } from "@playwright/test";

import { expectNoHorizontalScroll, isPhone, navigateTo, registerNewUser } from "./helpers";

const SCREENS: [label: string, heading: string][] = [
  ["Workflows", "My Workflows"],
  ["Executions", "Execution History"],
  ["AI Agents", "AI Agents"],
  ["Node Library", "Node Library"],
  ["Integrations", "Integrations"],
  ["Credentials", "Credentials"],
  ["Templates", "Templates"],
  ["Settings", "Settings"],
  ["Home", "Hi, Vijay"],
];

test("every screen is reachable from the navigation and fits the viewport", async ({ page }, info) => {
  await registerNewUser(page, info);
  for (const [label, heading] of SCREENS) {
    await navigateTo(page, info, label);
    await expect(page.getByRole("heading", { level: 1, name: heading })).toBeVisible();
    await expect(page.getByRole("status", { name: "Loading" })).toHaveCount(0);
    await expectNoHorizontalScroll(page);
    await page.screenshot({ path: `e2e-screenshots/${info.project.name}-${label.replace(/\s/g, "-").toLowerCase()}.png`, fullPage: true });
  }
});

test("create, open, rename and delete a workflow", async ({ page }, info) => {
  await registerNewUser(page, info);
  await navigateTo(page, info, "Workflows");
  await expect(page.getByText("No workflows yet")).toBeVisible();

  await page.getByRole("button", { name: "Create your first workflow" }).click();
  const sheet = page.getByRole("dialog", { name: "New workflow" });
  await sheet.getByLabel("Name").fill("Invoice processing");
  await sheet.getByRole("button", { name: "Create workflow" }).click();
  await expect(page.getByRole("link", { name: /Invoice processing/ })).toBeVisible();
  await expect(page.getByText("1 workflow", { exact: true })).toBeVisible();

  // Full-screen builder route: no bottom navigation.
  await page.getByRole("link", { name: /Invoice processing/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Invoice processing" })).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Main" })).toHaveCount(0);
  await page.getByRole("link", { name: "Back to workflows" }).click();

  await page.getByRole("button", { name: "Actions for Invoice processing" }).click();
  await page.getByRole("menuitem", { name: "Rename" }).click();
  const rename = page.getByRole("dialog", { name: "Rename workflow" });
  await rename.getByLabel("Name").fill("Invoices v2");
  await rename.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("link", { name: /Invoices v2/ })).toBeVisible();

  // Search hits the API.
  await page.getByPlaceholder("Search workflows").fill("zzz");
  await expect(page.getByText(/No workflows match/)).toBeVisible();
  await page.getByPlaceholder("Search workflows").fill("");

  await page.getByRole("button", { name: "Actions for Invoices v2" }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("dialog", { name: "Delete workflow?" }).getByRole("button", { name: "Delete" }).click();
  await expect(page.getByText("No workflows yet")).toBeVisible();

  // The dashboard counts come from the server.
  await navigateTo(page, info, "Home");
  await expect(page.getByRole("link", { name: /0\s*Workflows/ })).toBeVisible();
});

test("theme choice applies immediately and survives a reload", async ({ page }, info) => {
  await registerNewUser(page, info);
  await navigateTo(page, info, "Settings");
  await page.getByRole("radio", { name: "Dark" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  await expect(page.getByRole("radio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
  await page.screenshot({ path: `e2e-screenshots/${info.project.name}-settings-dark.png`, fullPage: true });
  await page.getByRole("radio", { name: "Light" }).click();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
});

test("node library search and detail sheet", async ({ page }, info) => {
  await registerNewUser(page, info);
  await navigateTo(page, info, "Node Library");
  await expect(page.getByText("41 nodes in 6 categories")).toBeVisible();
  await page.getByPlaceholder("Search nodes").fill("whatsapp");
  await page.getByRole("button", { name: /WhatsApp/ }).click();
  await expect(page.getByRole("dialog", { name: "WhatsApp" })).toContainText("integration.whatsapp");
  if (isPhone(info)) {
    // Bottom sheet hugs the bottom of the screen on phones.
    const box = await page.getByRole("dialog", { name: "WhatsApp" }).boundingBox();
    const vh = page.viewportSize()!.height;
    expect(Math.round(box!.y + box!.height)).toBeGreaterThanOrEqual(vh - 2);
  }
});
