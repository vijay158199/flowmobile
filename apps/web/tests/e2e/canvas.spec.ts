import { expect, test, type Page } from "@playwright/test";

import { isPhone, registerNewUser } from "./helpers";

async function newWorkflow(page: Page, name: string) {
  await page.goto("/workflows");
  await page.getByRole("button", { name: "Create your first workflow" }).click();
  const sheet = page.getByRole("dialog", { name: "New workflow" });
  await sheet.getByLabel("Name").fill(name);
  await sheet.getByRole("button", { name: "Create workflow" }).click();
  await expect(page).toHaveURL(/\/workflows\/edit\?id=/);
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  return new URL(page.url()).searchParams.get("id")!;
}

async function pick(page: Page, name: RegExp) {
  const drawer = page.getByRole("dialog", { name: "Add a node" });
  await drawer.getByRole("button", { name }).click();
  await expect(drawer).toBeHidden();
}

const node = (page: Page, name: string) => page.locator(`.react-flow__node:has([data-node-name="${name}"])`);
const edges = (page: Page) => page.locator(".react-flow__edge");
const status = (page: Page) => page.getByTestId("save-status");

/** The server's copy, fetched with a fresh access token from the refresh cookie. */
async function serverDraft(page: Page, id: string) {
  const auth = await (await page.request.post("/api/auth/refresh")).json();
  const res = await page.request.get(`/api/workflows/${id}/draft`, { headers: { Authorization: `Bearer ${auth.access_token}` } });
  return { status: res.status(), body: await res.json(), token: auth.access_token as string };
}

/** Long-press on touch, right-click with a mouse. */
async function openContextMenu(page: Page, target: ReturnType<Page["locator"]>, phone: boolean) {
  if (!phone) return target.click({ button: "right" });
  const box = (await target.boundingBox())!;
  const at = { clientX: box.x + box.width / 2, clientY: box.y + box.height / 2, pointerType: "touch", isPrimary: true, bubbles: true };
  await target.dispatchEvent("pointerdown", at);
  await page.waitForTimeout(700);
  await target.dispatchEvent("pointerup", at);
}

test("build a workflow on the canvas; it saves to the server", async ({ page }, info) => {
  await registerNewUser(page, info);
  const id = await newWorkflow(page, "Lead router");

  await page.getByRole("button", { name: "Add first node" }).click();
  await pick(page, /^Webhook Run/);
  await expect(node(page, "Webhook")).toBeVisible();
  // With a node selected, "Add after" places and connects the next one.
  await page.getByRole("toolbar", { name: "Selected nodes" }).getByRole("button", { name: "Add after" }).click();
  await expect(page.getByText('connected after “Webhook”')).toBeVisible();
  await pick(page, /^IF/);
  await expect(node(page, "IF")).toBeVisible();
  await expect(edges(page)).toHaveCount(1);

  // Undo / redo.
  await page.getByRole("banner").getByRole("button", { name: "Undo" }).click();
  await expect(node(page, "IF")).toHaveCount(0);
  await expect(edges(page)).toHaveCount(0);
  await page.getByRole("banner").getByRole("button", { name: "Redo" }).click();
  await expect(node(page, "IF")).toBeVisible();
  await expect(edges(page)).toHaveCount(1);

  // Add a third node with nothing selected, then connect by tapping two handles.
  await page.locator(".react-flow__pane").click({ position: { x: 30, y: 30 } });
  await page.getByRole("button", { name: "Add node", exact: true }).click();
  await pick(page, /^Wait/);
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Fit to screen" }).click();
  await page.waitForTimeout(400);
  await node(page, "IF").getByLabel("IF output True").click();
  await node(page, "Wait").getByLabel("Wait input").click();
  await expect(edges(page)).toHaveCount(2);

  // Rename through the context menu (long-press on phones, right-click on desktop).
  await openContextMenu(page, node(page, "Wait"), isPhone(info));
  const menu = page.getByRole("menu", { name: "Wait" });
  await expect(menu).toBeVisible();
  await menu.getByRole("menuitem", { name: "Rename" }).click();
  const rename = page.getByRole("dialog", { name: "Rename node" });
  await rename.getByLabel("Name").fill("webhook"); // clashes with "Webhook"
  await rename.getByRole("button", { name: "Save" }).click();
  await expect(rename.getByRole("alert")).toHaveText("Another node already has that name.");
  await rename.getByLabel("Name").fill("Notify sales");
  await rename.getByRole("button", { name: "Save" }).click();
  await expect(node(page, "Notify sales")).toBeVisible();

  await expect(status(page)).toHaveAttribute("data-status", "saved", { timeout: 10_000 });
  await page.screenshot({ path: `e2e-screenshots/${info.project.name}-canvas.png` });

  const saved = await serverDraft(page, id);
  expect(saved.status).toBe(200);
  expect(saved.body.draft.nodes.map((n: { name: string }) => n.name)).toEqual(["Webhook", "IF", "Notify sales"]);
  expect(saved.body.draft.edges).toHaveLength(2);
  expect(saved.body.draft.edges.map((e: { sourceHandle: string }) => e.sourceHandle).sort()).toEqual(["main", "true"]);

  // Reload: the canvas comes back from the server as it was.
  await page.reload();
  await expect(node(page, "Notify sales")).toBeVisible();
  await expect(edges(page)).toHaveCount(2);

  // Delete from the selection bar.
  await node(page, "Notify sales").click();
  await page.getByRole("toolbar", { name: "Selected nodes" }).getByRole("button", { name: "Delete" }).click();
  await expect(node(page, "Notify sales")).toHaveCount(0);
  await expect(edges(page)).toHaveCount(1);
  await expect(status(page)).toHaveAttribute("data-status", "saved", { timeout: 10_000 });
});

test("export and import workflow JSON", async ({ page }, info) => {
  await registerNewUser(page, info);
  await newWorkflow(page, "Exported");
  await page.getByRole("button", { name: "Add first node" }).click();
  await pick(page, /^Manual/);
  await expect(node(page, "Manual")).toBeVisible();

  await page.getByRole("button", { name: "More actions" }).click();
  const [download] = await Promise.all([page.waitForEvent("download"), page.getByRole("menuitem", { name: "Export JSON" }).click()]);
  expect(download.suggestedFilename()).toBe("exported.flow.json");
  const doc = JSON.parse(await (await download.createReadStream()).toArray().then((c) => Buffer.concat(c).toString()));
  expect(doc).toMatchObject({ schemaVersion: "1", nodes: [{ type: "trigger.manual", name: "Manual" }], edges: [] });

  // Import a two-node file: it replaces the canvas and can be undone.
  const imported = {
    schemaVersion: "1",
    nodes: [
      { id: "n_1", type: "trigger.schedule", name: "Every morning" },
      { id: "n_2", type: "ai.summarizer", name: "Summarise" },
    ],
    edges: [{ id: "e_1", source: "n_1", target: "n_2" }],
    ui: { positions: { n_1: [0, 0], n_2: [300, 0] } },
  };
  await page.getByTestId("import-input").setInputFiles({ name: "in.flow.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(imported)) });
  await expect(node(page, "Summarise")).toBeVisible();
  await expect(node(page, "Manual")).toHaveCount(0);
  await expect(edges(page)).toHaveCount(1);

  await page.getByTestId("import-input").setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("{not json") });
  await expect(page.getByText("That file isn't valid JSON.")).toBeVisible();

  await page.getByRole("banner").getByRole("button", { name: "Undo" }).click();
  await expect(node(page, "Manual")).toBeVisible();
});

test("a save from somewhere else is a conflict the user resolves", async ({ page }, info) => {
  await registerNewUser(page, info);
  const id = await newWorkflow(page, "Shared");
  await page.getByRole("button", { name: "Add first node" }).click();
  await pick(page, /^Manual/);
  await expect(status(page)).toHaveAttribute("data-status", "saved", { timeout: 10_000 });

  // Another device saves a different version.
  const { body, token } = await serverDraft(page, id);
  const other = { ...body.draft, nodes: [...body.draft.nodes, { id: "n_other", type: "logic.wait", name: "Wait" }] };
  const put = await page.request.put(`/api/workflows/${id}/draft`, {
    headers: { Authorization: `Bearer ${token}` },
    data: { draft: other, base_rev: body.draft_rev },
  });
  expect(put.status()).toBe(200);

  // Our next edit is based on the old revision.
  await page.getByRole("toolbar", { name: "Selected nodes" }).getByRole("button", { name: "Duplicate" }).click();
  const sheet = page.getByRole("dialog", { name: "This workflow changed somewhere else" });
  await expect(sheet).toBeVisible({ timeout: 10_000 });
  await expect(status(page)).toHaveAttribute("data-status", "conflict");
  await sheet.getByRole("button", { name: "Use the other version" }).click();
  await expect(node(page, "Wait")).toBeVisible();
  await expect(node(page, "Manual 2")).toHaveCount(0);
  await expect(status(page)).toHaveAttribute("data-status", "saved");
});

test("build a workflow offline; it syncs when the connection returns", async ({ page, context }, info) => {
  test.skip(process.env.E2E_DEV === "1", "offline needs the production service worker");
  await registerNewUser(page, info);
  await page.goto("/workflows");
  await page.waitForFunction(async () => {
    const reg = await navigator.serviceWorker.ready;
    return Boolean(reg.active);
  }, null, { timeout: 15_000 });
  await page.reload(); // let the worker control the page
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null, null, { timeout: 15_000 });

  await expect(page.getByText("No workflows yet")).toBeVisible();

  await context.setOffline(true);
  await page.getByRole("button", { name: "New workflow" }).click();
  const sheet = page.getByRole("dialog", { name: "New workflow" });
  await sheet.getByLabel("Name").fill("Made on the train");
  await sheet.getByRole("button", { name: "Create workflow" }).click();
  await expect(page).toHaveURL(/\/workflows\/edit\?id=/);
  const id = new URL(page.url()).searchParams.get("id")!;
  await expect(page.getByRole("heading", { level: 1, name: "Made on the train" })).toBeVisible();

  await page.getByRole("button", { name: "Add first node" }).click();
  await pick(page, /^Manual/);
  await page.getByRole("toolbar", { name: "Selected nodes" }).getByRole("button", { name: "Add after" }).click();
  await pick(page, /^Text Processor/);
  await expect(edges(page)).toHaveCount(1);
  await expect(status(page)).toHaveText("Saved on this device");
  // The debounced write reaches IndexedDB.
  await expect
    .poll(() =>
      page.evaluate(
        (wid) =>
          new Promise<number>((resolve) => {
            const req = indexedDB.open("flowmobile");
            req.onsuccess = () => {
              const get = req.result.transaction("drafts").objectStore("drafts").get(wid);
              get.onsuccess = () => resolve(get.result?.doc.nodes.length ?? -1);
            };
          }),
        id,
      ),
    )
    .toBe(2);

  // Survives a reload while still offline (served by the worker, drafts from IndexedDB).
  await page.reload();
  await expect(node(page, "Text Processor")).toBeVisible();
  await page.getByRole("link", { name: "Back to workflows" }).click();
  await expect(page.getByRole("heading", { name: "On this device only" })).toBeVisible();
  await expect(page.getByRole("link", { name: /Made on the train/ })).toBeVisible();

  // Reconnect: the app creates the workflow and saves the draft.
  await context.setOffline(false);
  await page.evaluate(() => window.dispatchEvent(new Event("online")));
  await expect(page.getByRole("heading", { name: "On this device only" })).toHaveCount(0, { timeout: 15_000 });
  const saved = await serverDraft(page, id);
  expect(saved.status).toBe(200);
  expect(saved.body.draft.name).toBe("Made on the train");
  expect(saved.body.draft.nodes.map((n: { type: string }) => n.type)).toEqual(["trigger.manual", "data.text_processor"]);
  expect(saved.body.draft.edges).toHaveLength(1);
});

test("touch: drag a node with a finger and pinch to zoom", async ({ page }, info) => {
  test.skip(!isPhone(info), "touch gestures are checked on the Android viewport");
  await registerNewUser(page, info);
  const id = await newWorkflow(page, "Touch");
  await page.getByRole("button", { name: "Add first node" }).click();
  await pick(page, /^Manual/);
  await page.locator(".react-flow__pane").click({ position: { x: 20, y: 20 } }); // deselect
  await page.waitForTimeout(400); // let the fit-to-node animation finish
  await expect(status(page)).toHaveAttribute("data-status", "saved", { timeout: 10_000 });
  const first = (await serverDraft(page, id)).body.draft;
  const y0 = first.ui.positions[first.nodes[0].id][1];

  const cdp = await page.context().newCDPSession(page);
  const touch = (type: "touchStart" | "touchMove" | "touchEnd", points: { x: number; y: number }[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points.map((p, i) => ({ ...p, id: i })) });

  // One-finger drag on the node moves it.
  const before = (await node(page, "Manual").boundingBox())!;
  const start = { x: before.x + 60, y: before.y + before.height / 2 };
  await touch("touchStart", [start]);
  for (let i = 1; i <= 8; i++) await touch("touchMove", [{ x: start.x + i * 10, y: start.y + i * 15 }]);
  await touch("touchEnd", []);
  const after = (await node(page, "Manual").boundingBox())!;
  expect(after.x - before.x).toBeGreaterThan(50);
  expect(after.y - before.y).toBeGreaterThan(80);

  // Two-finger pinch out on the empty canvas zooms in.
  const zoom = async () =>
    Number((await page.locator(".react-flow__viewport").getAttribute("style"))!.match(/scale\(([\d.]+)\)/)![1]);
  const z0 = await zoom();
  const c = { x: 206, y: 700 };
  await touch("touchStart", [{ x: c.x - 30, y: c.y }, { x: c.x + 30, y: c.y }]);
  for (let i = 1; i <= 8; i++) await touch("touchMove", [{ x: c.x - 30 - i * 12, y: c.y }, { x: c.x + 30 + i * 12, y: c.y }]);
  await touch("touchEnd", []);
  await expect.poll(zoom).toBeGreaterThan(z0 * 1.3);

  // The moved position is what gets saved.
  await expect(status(page)).toHaveAttribute("data-status", "saved", { timeout: 10_000 });
  await expect
    .poll(async () => {
      const d = (await serverDraft(page, id)).body.draft;
      return d.ui.positions[d.nodes[0].id][1] - y0;
    })
    .toBeGreaterThan(50);
});
