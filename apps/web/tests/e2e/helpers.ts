import { expect, type Page, type TestInfo } from "@playwright/test";

export const PASSWORD = "correct-horse-42";

export function uniqueEmail(info: TestInfo) {
  return `e2e-${info.project.name}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.com`;
}

export async function registerNewUser(page: Page, info: TestInfo, name = "Vijay") {
  const email = uniqueEmail(info);
  await page.goto("/register");
  await page.getByLabel("Your name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: `Hi, ${name}` })).toBeVisible();
  return email;
}

export async function expectNoHorizontalScroll(page: Page) {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

export const isPhone = (info: TestInfo) => info.project.name === "android";

/** Go to a screen the way a person would: bottom bar or More on phones, side rail on desktop. */
export async function navigateTo(page: Page, info: TestInfo, label: string) {
  const nav = page.getByRole("navigation", { name: "Main" }).filter({ visible: true });
  const direct = nav.getByRole("link", { name: label, exact: true });
  if (isPhone(info) && (await direct.count()) === 0) {
    await nav.getByRole("link", { name: "More", exact: true }).click();
    await page.getByRole("main").getByRole("link", { name: new RegExp(`^${label}`) }).click();
  } else {
    await direct.click();
  }
}
