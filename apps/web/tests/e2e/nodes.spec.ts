import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { expect, test, type Locator, type Page } from "@playwright/test";

import type { NodeSpec, Param, Registry } from "../../lib/nodes/types";
import { defaultParameters, isVisible, visibleSlots } from "../../lib/nodes/validate";

import { isPhone, registerNewUser } from "./helpers";

/**
 * Phase 4 "done when": every node type can be added from the library and configured through its
 * generated settings page, and invalid parameters show inline errors. Values are typed into the
 * real form the way a person would; nothing is injected into the workflow directly.
 */

const REGISTRY = JSON.parse(readFileSync(resolve(process.cwd(), "lib/generated/registry.json"), "utf8")) as Registry;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Plausible, valid values for required fields, by key. Anything else gets SAMPLE_TEXT. */
const SAMPLE: Record<string, string> = {
  cron: "0 9 * * 1-5",
  until: "2027-01-04T09:00:00Z",
  field: "email",
  find: "foo",
  url: "https://example.com/api/leads",
  baseUrl: "https://api.example.com",
  path: "/v1/items",
  cursorPath: "meta.next",
  template: "order_update",
  to: "ops@example.com",
  subject: "Daily report",
  query: "is:unread",
  labelName: "Processed",
  spreadsheetId: "1AbCdEfGhIjKlMnOpQrStUvWxYz012345",
  keyColumn: "id",
  table: "public.leads",
  model: "test-model-1",
  name: "urgent",
  value: "{{ $json.status }}",
};
const SAMPLE_TEXT = "Hello {{ $json.name }}";

/** Credential field values that pass the server's per-type validation. */
function credentialData(type: string): Record<string, unknown> {
  const ct = REGISTRY.credentialTypes.find((c) => c.type === type)!;
  const special: Record<string, unknown> = {
    botToken: `123456789:${"A".repeat(35)}`,
    phoneNumberId: "1098765432",
    baseUrl: "http://localhost:11434",
    headerName: "X-Api-Key",
    serviceAccountJson: JSON.stringify({ type: "service_account", client_email: "bot@example.iam.gserviceaccount.com" }),
    fromAddress: "bot@example.com",
  };
  const data: Record<string, unknown> = {};
  for (const f of ct.fields) {
    if (!f.required) continue;
    if (f.key in special) data[f.key] = special[f.key];
    else if (f.kind === "integer") data[f.key] = 5432;
    else if (f.kind === "select") data[f.key] = f.options[0].value;
    else data[f.key] = f.kind === "secret" || f.kind === "secret_text" ? "test-secret-value" : "example";
  }
  return data;
}

async function token(page: Page) {
  const auth = await (await page.request.post("/api/auth/refresh")).json();
  return auth.access_token as string;
}

/** One saved credential per creatable type, through the real API. Returns ids by type. */
async function seedCredentials(page: Page) {
  const headers = { Authorization: `Bearer ${await token(page)}` };
  const ids: Record<string, string> = {};
  for (const ct of REGISTRY.credentialTypes.filter((c) => c.creatable)) {
    const res = await page.request.post("/api/credentials", { headers, data: { type: ct.type, name: `Test ${ct.name}`, data: credentialData(ct.type) } });
    expect(res.status(), `create ${ct.type}: ${await res.text()}`).toBe(201);
    ids[ct.type] = (await res.json()).id;
  }
  return ids;
}

async function newWorkflow(page: Page, name: string) {
  await page.goto("/workflows");
  await page.getByRole("button", { name: "Create your first workflow" }).click();
  const sheet = page.getByRole("dialog", { name: "New workflow" });
  await sheet.getByLabel("Name").fill(name);
  await sheet.getByRole("button", { name: "Create workflow" }).click();
  await expect(page).toHaveURL(/\/workflows\/edit\?id=/);
  return new URL(page.url()).searchParams.get("id")!;
}

async function addNode(page: Page, spec: NodeSpec, first: boolean) {
  // Tap empty canvas to clear the selection, which brings back the Add node button.
  if (!first) await page.locator(".react-flow__pane").click({ position: { x: 8, y: 8 } });
  await page.getByRole("button", { name: first ? "Add first node" : "Add node", exact: true }).click();
  const drawer = page.getByRole("dialog", { name: "Add a node" });
  await drawer.getByLabel("Search nodes").fill(spec.name);
  await drawer.getByRole("button", { name: new RegExp(`^${esc(spec.name)}\\s+${esc(spec.description.slice(0, 12))}`) }).click();
  await expect(drawer).toBeHidden();
}

const panelOf = (page: Page, nodeName: string) => page.getByRole("dialog", { name: `${nodeName} settings` });
const field = (scope: Locator, key: string) => scope.locator(`[data-param="${key}"]`).first();

async function fillParam(panel: Locator, p: Param) {
  const f = field(panel, p.key);
  const sample = SAMPLE[p.key];
  switch (p.kind) {
    case "string":
      return f.getByRole("textbox").fill(sample ?? "example");
    case "text":
      return f.getByRole("textbox").fill(sample ?? SAMPLE_TEXT);
    case "code":
      return f.getByRole("textbox").fill(p.language === "sql" ? "select * from leads where id = $1" : "<h1>{{ $json.title }}</h1>");
    case "json":
      return f.getByRole("textbox").fill('{"type": "object", "properties": {"label": {"type": "string"}}}');
    case "number":
    case "integer":
      return f.getByRole("textbox").fill(String(p.min ?? 1));
    case "select":
      return f.getByRole("combobox").selectOption(p.options[0].value);
    case "list":
      await f.getByRole("button", { name: /^Add / }).click();
      return f.getByLabel(`${p.label} 1`).fill(sample ?? "id");
    case "keyvalue":
      await f.getByRole("button", { name: /^Add / }).click();
      await f.getByLabel(`${p.label} 1 name`).fill("status");
      return f.getByLabel(`${p.label} 1 value`).fill("{{ $json.status }}");
    case "collection": {
      await f.getByRole("button", { name: /^Add / }).click();
      const row = f.locator('[data-row="0"]').first();
      for (const sub of p.fields) {
        if (sub.required && sub.default == null) await fillParam(row, sub);
      }
      return;
    }
    default:
      throw new Error(`no filler for ${p.kind}`);
  }
}

/** Open a node's settings, fill every required field and credential, and check it reads Ready. */
async function configure(page: Page, spec: NodeSpec, creds: Record<string, string>) {
  await page.getByRole("toolbar", { name: "Selected nodes" }).getByRole("button", { name: "Settings" }).click();
  const panel = panelOf(page, spec.name);
  await expect(panel).toBeVisible();
  const status = panel.getByTestId("config-status");

  const values = defaultParameters(spec);
  const missing = spec.parameters.filter((p) => p.required && p.default == null && isVisible(p.showIf, values, spec.parameters));
  const slots = visibleSlots(spec, values).filter((s) => s.required);
  const expected = missing.length + slots.length;
  // A fresh node shows exactly the problems its schema predicts, each inline.
  await expect(status).toHaveText(expected ? `${expected} to fix` : "Ready");
  await expect(panel.getByTestId("field-error")).toHaveCount(expected);

  for (const p of missing) await fillParam(panel, p);
  let blocked = 0;
  for (const slot of slots) {
    const type = slot.types.find((t) => creds[t]);
    if (!type) {
      // Only Google sign-in is not creatable yet; the page says so instead of offering a fake.
      blocked++;
      await expect(panel.locator(`[data-credential="${slot.key}"]`)).toContainText("arrives in Phase 10");
      continue;
    }
    await panel.locator(`[data-credential="${slot.key}"]`).getByRole("combobox").selectOption(creds[type]);
  }
  await expect(status).toHaveText(blocked ? `${blocked} to fix` : "Ready");
  await expect(panel.getByTestId("field-error")).toHaveCount(blocked);
  await panel.getByRole("button", { name: "Done" }).click();
  await expect(panel).toBeHidden();
  return blocked;
}

const CATEGORIES = [...new Set(REGISTRY.nodes.map((n) => n.category))];

test.describe.configure({ mode: "parallel" });

for (const category of CATEGORIES) {
  test(`every ${category} node can be added and configured`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await registerNewUser(page, info);
    const creds = await seedCredentials(page);
    const id = await newWorkflow(page, `All ${category} nodes`);
    const specs = REGISTRY.nodes.filter((n) => n.category === category);
    const blocked: string[] = [];
    for (const [i, spec] of specs.entries()) {
      await addNode(page, spec, i === 0);
      if (await configure(page, spec, creds)) blocked.push(spec.type);
      // The canvas badge agrees with the settings page.
      const node = page.locator(`.react-flow__node:has([data-node-name="${spec.name}"])`);
      await expect(node.getByTestId("node-issues")).toHaveCount(blocked.includes(spec.type) ? 1 : 0);
    }
    expect(blocked).toEqual(category === "integration" ? ["integration.gmail"] : []);

    // Everything typed in reached the server's copy of the workflow.
    await expect(page.getByTestId("save-status")).toHaveAttribute("data-status", "saved", { timeout: 10_000 });
    const res = await page.request.get(`/api/workflows/${id}/draft`, { headers: { Authorization: `Bearer ${await token(page)}` } });
    const draft = (await res.json()).draft as { nodes: { type: string; parameters?: Record<string, unknown>; credentials?: Record<string, string> }[] };
    expect(draft.nodes.map((n) => n.type).sort()).toEqual(specs.map((s) => s.type).sort());
    for (const n of draft.nodes) {
      const spec = specs.find((s) => s.type === n.type)!;
      for (const slot of visibleSlots(spec, n.parameters ?? {}).filter((s) => s.required)) {
        if (slot.types.some((t) => creds[t])) expect(Object.values(creds)).toContain(n.credentials?.[slot.key]);
      }
    }
  });
}

test("inline errors, node settings, and closing with the back button", async ({ page }, info) => {
  await registerNewUser(page, info);
  await newWorkflow(page, "Errors");
  const http = REGISTRY.nodes.find((n) => n.type === "integration.http_request")!;
  await addNode(page, http, true);
  await page.getByRole("toolbar", { name: "Selected nodes" }).getByRole("button", { name: "Settings" }).click();
  const panel = panelOf(page, "HTTP Request");
  const url = field(panel, "url");

  await expect(url.getByTestId("field-error")).toHaveText("Required");
  await url.getByRole("textbox").fill("example.com");
  await expect(url.getByTestId("field-error")).toContainText("http");
  await expect(url.getByRole("textbox")).toHaveAttribute("aria-invalid", "true");
  await url.getByRole("textbox").fill("https://example.com");
  await expect(url.getByTestId("field-error")).toHaveCount(0);
  // Expressions are allowed where the value is only known at run time.
  await url.getByRole("textbox").fill("{{ $json.callback }}");
  await expect(url.getByTestId("field-error")).toHaveCount(0);

  // Number limits.
  const timeout = panel.getByRole("tab", { name: "Node settings" });
  await timeout.click();
  const name = panel.getByLabel("Name", { exact: true });
  await name.fill("");
  await expect(panel.getByText("Enter a name. The node keeps its last valid name.")).toBeVisible();
  await name.fill("Call CRM");
  await expect(page.getByRole("dialog", { name: "Call CRM settings" })).toBeVisible();
  await page.getByRole("dialog", { name: "Call CRM settings" }).getByRole("tab", { name: "Parameters" }).click();

  // Choosing a different auth method swaps the credential slot that is asked for.
  const renamed = page.getByRole("dialog", { name: "Call CRM settings" });
  await field(renamed, "auth").getByRole("combobox").selectOption("bearer");
  await expect(renamed.locator('[data-credential="bearer"]')).toBeVisible();
  await expect(renamed.getByTestId("config-status")).toHaveText("1 to fix");

  // Add the credential without leaving the node; the secret is never shown again.
  await renamed.getByRole("button", { name: "Add bearer token" }).click();
  const sheet = page.getByRole("dialog", { name: "Add credential" });
  await sheet.getByLabel("Name").fill("CRM token");
  await sheet.getByLabel("Token").fill("crm-secret-token-123");
  await sheet.getByRole("button", { name: /^Save/ }).click();
  await expect(sheet).toBeHidden();
  await expect(renamed.locator('[data-credential="bearer"]').getByRole("combobox")).toHaveValue(/.+/);
  await expect(renamed.getByTestId("config-status")).toHaveText("Ready");
  expect(await page.content()).not.toContain("crm-secret-token-123");

  // Android back (and browser back) closes the page and stays in the editor.
  await page.goBack();
  await expect(renamed).toBeHidden();
  await expect(page).toHaveURL(/\/workflows\/edit\?id=/);

  // One undo step reverts the whole settings session.
  await page.getByRole("banner").getByRole("button", { name: "Undo" }).click();
  await expect(page.locator('.react-flow__node:has([data-node-name="HTTP Request"])')).toBeVisible();

  // Double-click (desktop) or the context menu opens settings too.
  const node = page.locator('.react-flow__node:has([data-node-name="HTTP Request"])');
  if (isPhone(info)) {
    const box = (await node.boundingBox())!;
    const at = { clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, pointerType: "touch", isPrimary: true, bubbles: true };
    await node.dispatchEvent("pointerdown", at);
    await page.waitForTimeout(700);
    await node.dispatchEvent("pointerup", at);
    await page.getByRole("menuitem", { name: "Open settings" }).click();
  } else {
    await node.dblclick();
  }
  await expect(panelOf(page, "HTTP Request")).toBeVisible();
  await page.waitForTimeout(250); // let the 160ms fade-in finish
  await page.screenshot({ path: `e2e-screenshots/${info.project.name}-node-config.png` });
  await page.keyboard.press("Escape");
  await expect(panelOf(page, "HTTP Request")).toBeHidden();
});

test("credentials screen: add, edit without revealing the secret, delete", async ({ page }, info) => {
  await registerNewUser(page, info);
  await page.goto("/credentials");
  await page.getByRole("button", { name: "Add a credential" }).click();
  const sheet = page.getByRole("dialog", { name: "Add credential" });
  await sheet.getByLabel("Type").selectOption("telegram_bot");
  await sheet.getByLabel("Name").fill("Alerts bot");
  await sheet.getByLabel("Bot token").fill("not-a-token");
  await sheet.getByRole("button", { name: /^Save/ }).click();
  await expect(sheet.getByRole("alert")).toBeVisible();
  await sheet.getByLabel("Bot token").fill(`123456789:${"b".repeat(35)}`);
  await sheet.getByRole("button", { name: /^Save/ }).click();
  await expect(sheet).toBeHidden();
  const row = (name: string) => page.getByRole("main").getByRole("button", { name: new RegExp(`^${esc(name)} Telegram bot`) });
  await expect(row("Alerts bot")).toBeVisible();

  await row("Alerts bot").click();
  const edit = page.getByRole("dialog", { name: "Edit Alerts bot" });
  await expect(edit.getByLabel("Bot token")).toHaveValue("");
  await expect(edit.getByText("Saved. Leave empty to keep it.")).toBeVisible();
  await edit.getByLabel("Name").fill("Alerts bot (prod)");
  await edit.getByRole("button", { name: /^Save/ }).click();
  await expect(row("Alerts bot (prod)")).toBeVisible();
  await page.screenshot({ path: `e2e-screenshots/${info.project.name}-credentials.png` });

  await page.getByRole("button", { name: "Delete Alerts bot (prod)" }).click();
  await page.getByRole("dialog", { name: "Delete credential?" }).getByRole("button", { name: "Delete" }).click();
  await expect(row("Alerts bot (prod)")).toHaveCount(0);
});
