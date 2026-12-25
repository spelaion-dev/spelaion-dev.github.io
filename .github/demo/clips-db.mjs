// The clips of SpelaionDB's docs: `node clips-db.mjs` records them all, and `node clips-db.mjs
// explorer-plug` only that one. `--dry` rehearses them with pictures. .github/docs-site/clips-db.json says where
// each one goes.
import { clips } from "./clips.mjs";
import { HEIGHT, sleep, until, WIDTH } from "./lib.mjs";
import { agent, clients, connection, lockedKey, place, sessions } from "./more-db.mjs";
import { copyGrid, open, settle } from "./open-db.mjs";

/** The parts of the window more than one clip needs. */
const parts = (page) => ({
  row: (name) => page.locator("[role=treeitem]").filter({ has: page.locator(".label", { hasText: new RegExp(`^${name}$`) }) }),
  tool: (name) => page.getByRole("button", { name, exact: true }),
  item: (name) => page.locator("[role^=menuitem]", { hasText: name }).first(),
  /** Opens a row of the tree, unless it is, and waits for one of those inside. */
  open: async (name, inside) => {
    const { row } = parts(page);
    if (!await row(inside).isVisible()) await row(name).last().locator(".twisty").click();
    await row(inside).first().waitFor();
  },
  dialog: page.getByRole("dialog").last(),
  /** The tab in front, and in it a button and the text of a cell or a header of its grid. */
  tab: page.locator(".tab-panel:not([hidden])"),
  button: (name) => page.locator(".tab-panel:not([hidden])").getByRole("button", { name, exact: true }),
  cell: (text, nth = 0) => page.locator(".tab-panel:not([hidden]) .grid-copy text", { hasText: text }).nth(nth),
});
const invoke = (page, command, args) => page.evaluate(([c, a]) => window.__TAURI_INTERNALS__.invoke(c, a), [command, args]);

/** What a filter left out of the tree: if it is still there, the filter did nothing. */
const gone = (page) => parts(page).row("Cache").waitFor({ state: "detached" });

/** What a box holds with this text: a check and its words, or a field and its name. */
const label = (box, text) => box.locator("label", { hasText: text }).first();
const button = (box, name) => box.getByRole("button", { name, exact: true });

/**
 * Turns the wheel over what scrolls until `what` is in sight, with room below. At the end of a form
 * give it less: the player, going straight to the last moment, does not scroll as far.
 */
async function bring({ page, to, sleep }, what, room = 70) {
  const look = () => what.evaluate((element, room) => {
    let box = element.parentElement;
    while (box && !(box.scrollHeight > box.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
    if (!box) return { left: 0 };
    const { x, y, width, height, bottom } = box.getBoundingClientRect();
    const end = box.scrollTop + box.clientHeight >= box.scrollHeight - 1;
    return { left: end ? 0 : element.getBoundingClientRect().bottom + room - bottom, at: [x + width * 0.6, y + height * 0.6] };
  }, room);
  let { left, at } = await look();
  if (left <= 0) return;
  await to(...at, 350);
  for (let turns = 0; left > 0 && turns < 60; turns++) {
    await page.mouse.wheel(0, Math.min(left + 1, 80));
    await sleep(45);
    ({ left } = await look());
  }
  // The wheel's last turn is still moving it.
  await sleep(450);
}

/**
 * Where to look at an option of a dialog: at all its width and, on a phone, from its left edge or,
 * for what is on the right, from the other one.
 */
async function within(dialog, what) {
  const box = await dialog.boundingBox();
  const all = await Promise.all([what].flat().map((one) => one.boundingBox()));
  const top = Math.min(...all.map((b) => b.y));
  const middle = (top + Math.max(...all.map((b) => b.y + b.height))) / 2;
  const left = Math.min(...all.map((b) => b.x)) - box.x;
  const from = (high) => Math.max(0, Math.min(760 - high, middle - high / 2));
  const wide = box.width + 24;
  const high = Math.round(wide * 0.6);
  return {
    area: [box.x - 12, from(high), wide, high],
    phone: [left > 330 ? box.x + box.width - 372 : box.x - 6, Math.min(from(316), top - 20), 380, 316],
  };
}

/** On a phone, what starts a little before the option: its check would be on the very edge. */
async function beside(what) {
  const { x, y } = await [what].flat()[0].boundingBox();
  return { phone: [x - 22, Math.max(0, y - 130), 380, 316] };
}

/** Leads to a page of Settings, and shows there what `option` finds. */
const setting = (category, option, where) => ({
  act: async (go) => {
    const { tool, dialog } = parts(go.page);
    await go.step(tool("Settings"));
    await go.step(button(dialog, category), { dx: 0.5 });
    const what = option(dialog);
    await bring(go, [what].flat().at(-1));
    await go.show(what, { tight: true, dy: 0.95, ...await beside(what), ...where });
  },
});

/** Leads to a connection type's dialog in Settings, and shows there a check. */
const typeOf = (name, text) => ({
  act: async (go) => {
    const { tool, dialog } = parts(go.page);
    await go.step(tool("Settings"));
    await go.step(button(dialog, "Connection types"), { dx: 0.5 });
    await go.step(button(dialog.getByRole("listitem", { name }), "Edit…"));
    const what = label(dialog, text);
    await bring(go, what);
    await go.show(what, { tight: true, dy: 0.95, ...await beside(what) });
  },
});

/**
 * Leads to the form of a new connection and, in the tab `tab`, shows what `option` finds. `after`
 * goes on from there.
 */
const form = (tab, option, { engine = "PostgreSQL", way = [], after, room, ...where } = {}) => ({
  act: async (go) => {
    const { tool, dialog } = parts(go.page);
    await go.step(tool("Add connection").first());
    const choice = button(dialog, engine);
    await bring(go, choice);
    await go.step(choice);
    if (tab) await go.step(dialog.getByRole("tab", { name: tab, exact: true }), { dx: 0.5 });
    for (const next of way) await go.step(next(dialog));
    const what = option(dialog);
    await bring(go, [what].flat().at(-1), room);
    await go.show(what, { tight: true, dy: 0.95, ...await within(dialog, what), ...where });
    await after?.(go, dialog);
  },
});
/** The same, in the editor of a new network profile, which opens from the SSH tab. */
const profile = (option, more) => form("SSH", option, { ...more, way: [(dialog) => button(dialog, "New profile…")] });

/** Leads to an item of a row's menu in the tree. `more` is how much of the menu is seen above and below it. */
const menu = (row, name, { before, up = 190, high = 330, ...where } = {}) => ({
  before: async (go) => { await before?.(parts(go.page), go); },
  act: async (go) => {
    const { item, row: find } = parts(go.page);
    await go.step(find(row).last(), { button: "right", dx: 0.45 });
    const option = item(name);
    await option.waitFor();
    const { y } = await option.boundingBox();
    await go.show(option, { area: [48, Math.max(0, y - up), 440, high], dx: 0.6, ...where });
  },
});
/** Orders dev, open as far as its tables. */
const tables = async ({ open }) => {
  await open("Orders dev", "public");
  await open("public", "Tables");
  await open("Tables", "orders");
  await sleep(300);
};

/** A query tab on a connection, with a text in it and, with `run`, its rows. */
async function query({ page }, text, { on = "Orders dev", run = false } = {}) {
  const { row, tab, button } = parts(page);
  await row(on).last().dblclick();
  await tab.locator(".status-connected").first().waitFor();
  await tab.locator(".cm-content").first().click();
  await page.keyboard.insertText(text);
  await page.keyboard.press("Escape");
  if (run) {
    await button("Run statement").click();
    await tab.locator(".grid-copy text").first().waitFor();
  }
  await sleep(500);
}
const BY_COUNTRY = `SELECT c.country, count(*) AS orders, sum(o.total) AS total
FROM orders AS o
JOIN customers AS c ON c.id = o.customer_id
GROUP BY c.country
ORDER BY total DESC;`;
const rows = (go) => query(go, BY_COUNTRY, { run: true });

/** The data of a table, in its tab. */
async function data({ page }, name = "orders") {
  const { row, tab } = parts(page);
  await tables(parts(page));
  await row(name).dblclick();
  await tab.locator(".grid-copy text").first().waitFor();
  await sleep(500);
}

/** A notebook with a cell which, with `run`, has run. */
async function notebook({ page }, run) {
  const { tool, item, tab } = parts(page);
  await tool("Open a file or a recent one").click();
  await item("New notebook").click();
  await tab.getByRole("combobox", { name: "Connection" }).selectOption({ label: "Orders dev (postgres, Development)" });
  await tab.locator(".cm-content").first().click();
  await page.keyboard.insertText("SELECT * FROM orders");
  await page.keyboard.press("Escape");
  if (run) {
    await button(tab, "Run cell_1").click();
    await tab.locator(".grid-copy text").first().waitFor();
  }
  await sleep(500);
}

/** An agent at work on Reports, a connection of the person's own that asks before each write. */
const REPORTS = { "personal/connections/reports.toml": connection("Reports", 'env = "dev"\n\n[mcp]\nexposed = true\nwrites = "confirm"\n') };
let working;
async function calls({ page }) {
  // A write that waits would say so in a notification of Windows.
  await invoke(page, "set_mcp_approval_settings", { settings: { ask: false, waitSeconds: 120, notify: false, raiseWindow: false } });
  working = await agent(env);
  await working.call("list_connections", {});
  await working.call("run_query", { connection: "~/reports", sql: "SELECT status, count(*) FROM orders GROUP BY status" });
  await working.call("run_query", { connection: "~/reports", sql: "SELECT order_total(1042)" });
  await working.call("execute_write", { connection: "~/reports", sql: "DELETE FROM orders" });
}
/** Its write waits for an answer in the app. */
const ask = () => { working.call("execute_write", { connection: "~/reports", sql: "UPDATE orders SET status = 'refunded' WHERE id = 1042" }).catch(() => {}); };
/** Leads to a tab of the page of the MCP server. */
async function server(go, tab) {
  const { tool } = parts(go.page);
  await go.step(tool("MCP server"));
  const page = go.page.getByRole("region", { name: "MCP server", exact: true });
  await page.waitFor();
  if (tab) await go.step(page.getByRole("radiogroup", { name: "MCP server sections" }).getByText(tab, { exact: true }));
  await sleep(300);
  return page;
}

/** Leads to its Security tab, and shows there what `option` finds. */
const security = (option) => ({
  act: async (go) => {
    const page = await server(go, "Security");
    const what = [option(page)].flat();
    await bring(go, what.at(-1));
    const { y } = await what[0].boundingBox();
    const from = Math.max(0, y - 130);
    await go.show(what, { tight: true, dy: 0.95, area: [58, from, 620, 380], phone: [58, from, 380, 316] });
  },
});

/** Leads to a view of the monitor of Orders dev. */
async function monitor(go, view) {
  const { tool } = parts(go.page);
  await go.step(tool("Processes"));
  await go.step(go.page.getByRole("complementary").getByRole("button", { name: "Orders dev" }));
  const page = go.page.getByRole("region", { name: "Processes", exact: true });
  await page.waitFor();
  if (view) await go.step(page.getByRole("radiogroup", { name: "View" }).getByText(view, { exact: true }));
  await page.locator("tbody tr").first().waitFor();
  await sleep(400);
  return page;
}

async function closeTabs(page) {
  const tabs = page.locator(".tabbar [role=tab]");
  if (!await tabs.count()) return;
  await page.keyboard.press("Control+Shift+W");
  await tabs.first().waitFor({ state: "detached" });
}

/** A filter of the explorer that leaves nothing out. */
const ALL = { include: [], exclude: [] };

let settled = false;
let busy = false;
let dir;
let env;
let back;
/** Ends the agent and the server's sessions of a clip. */
async function rest() {
  await working?.close();
  if (busy) await sessions.end();
  working = busy = undefined;
}
await clips("db", {
  open: async () => {
    const run = await open((folder) => { dir = folder; return clients(folder); });
    env = run.env;
    return { ...run, close: async () => { await rest(); await run.close(); } };
  },
  ready: async (page, { files }) => {
    // A picture of what went wrong with another clip gives the window its own size again.
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Emulation.setDeviceMetricsOverride", { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
    // The first time, the app has to be put in English and the folder trusted.
    if (!settled) await settle(page);
    settled = true;
    // What another clip left on.
    await rest();
    // The window was just loaded and numbers its tabs from 1 again, but the app keeps those of
    // before, and the questions nobody answered.
    for (let n = 1; n < 10; n++) {
      await invoke(page, "answer_interaction", { id: n, accept: false, secret: null, remember: false });
      await invoke(page, "disconnect", { session: `tab-${n}` });
      await invoke(page, "release_results", { session: `tab-${n}` });
    }
    const connections = page.locator(".connection-row").first();
    const all = page.getByRole("button", { name: "Show all", exact: true });
    const { tool } = parts(page);
    await tool("Connections").first().waitFor();
    await closeTabs(page);
    for (const { connection: used } of await invoke(page, "recent_connections")) {
      await invoke(page, "set_explorer_filter", { connection: used, filter: { schemas: ALL, objects: ALL, columns: ALL } });
      await invoke(page, "forget_recent_connection", { connection: used });
    }
    const reload = back || files;
    back?.();
    back = files && place(dir, typeof files === "function" ? files(dir) : files);
    if (reload) await page.reload();
    await tool("Connections").first().waitFor();
    if (await tool("Connections").first().getAttribute("aria-pressed") !== "true") await tool("Connections").first().click();
    await connections.or(all).waitFor();
    if (await all.isVisible()) await all.click();
    await connections.waitFor();
    if (reload) await closeTabs(page);
    await invoke(page, "set_mcp_approval_settings", { settings: { ask: false, waitSeconds: 120, notify: true, raiseWindow: false } });
    await copyGrid(page);
    await sleep(300);
  },
  // By page of the guide.
  list: {
    // Adding connections.
    "connections-add": {
      act: async ({ page, show }) => {
        await show(parts(page).tool("Add connection").first(), { area: [48, 8, 290, 300] });
      },
    },
    "connections-name": setting("Connections", (page) => label(page, "Pattern")),
    "connections-url": {
      act: async ({ page, step, show, click, type }) => {
        const { tool, dialog } = parts(page);
        await step(tool("Add connection").first());
        const box = dialog.getByRole("textbox", { name: "Or paste a connection URL" });
        const what = [box, button(dialog, "Use URL")];
        await show(what, { dx: 0.6, ...await within(dialog, what) });
        await click(box, { dx: 0.6 });
        await type("postgres://shop@db.internal:5432/orders", 30);
      },
    },
    "connections-save-in": form("Options", (page) => page.getByRole("radiogroup", { name: "Save in" })),
    "connections-password": form("Main", (page) => [label(page, "Method"), label(page, "Save password")]),
    "connections-agents": form("Options", (page) => [label(page, "Expose to AI agents"), label(page, "Agents can")]),
    "connections-file": form(null, (page) => [button(page, "Browse…"), button(page, "New database…")], { engine: "SQLite" }),
    "connections-databases": form("Main", (page) => page.getByRole("radiogroup", { name: "Databases" }), { room: 6 }),
    "connections-spanner": form(null, (page) => [label(page, "Emulator address"), label(page, "Service account key or access token")], { engine: "Google Cloud Spanner" }),
    "connections-folder": menu("Orders dev", "New folder…"),
    "connections-move": menu("Orders dev", "Move to folder…"),
    "connections-edit": menu("Orders dev", "Edit…", { up: 90, high: 350 }),

    // SSH tunnels, proxies, Kubernetes and AWS SSM.
    "tunnels-ssh": form("SSH", (page) => button(page, "New profile…")),
    "tunnels-passphrase": {
      files: (dir) => ({
        "personal/tunnels/office.toml": `schema_version = 1\n\n[[hops]]\nhost = "127.0.0.1"\nport = 25222\nuser = "deploy"\nauth = ["key"]\nidentity_file = '${lockedKey(dir)}'\n`,
        "personal/connections/stock.toml": connection("Stock", 'tunnel = "office"\n'),
      }),
      before: async ({ page }) => {
        // The first time, the app also asks whether it is the right server.
        const { row, dialog } = parts(page);
        await row("Stock").last().dblclick();
        await button(dialog, "Trust and remember").click();
        await dialog.getByRole("checkbox").waitFor();
        await button(dialog, "Cancel").click();
        await dialog.waitFor({ state: "detached" });
        await closeTabs(page);
      },
      act: async ({ page, step, show }) => {
        const { row, dialog } = parts(page);
        await step(row("Stock").last(), { twice: true, dx: 0.45 });
        const remember = label(dialog, "Remember in the system keychain");
        await remember.waitFor();
        await sleep(300);
        await show(remember, { area: dialog, tight: true, dy: 0.95 });
      },
    },
    "tunnels-agent-key": profile((page) => label(page, "Only this key from the agent")),
    "tunnels-proxy": profile((page) => label(page, "Go through a SOCKS or HTTP proxy"), { after: ({ press }) => press() }),
    "tunnels-kubernetes": form("Kubernetes", (page) => label(page, "Connect through kubectl port-forward")),
    "tunnels-kubernetes-profile": form("Kubernetes", (page) => button(page, "New profile…")),
    "tunnels-ssm": profile((page) => label(page, "AWS SSM"), { after: ({ press }) => press() }),
    "tunnels-program": profile((page) => label(page, "Run a program before connecting"), { after: ({ press }) => press() }),

    // Importing from other clients.
    "import-open": {
      act: async ({ page, step, show }) => {
        const { tool, item } = parts(page);
        await step(tool("More ways to add connections"));
        await show(item("Import connections from another client…"), { dx: 0.6 });
      },
    },
    "import-choose": {
      act: async ({ page, step, show }) => {
        const { tool, item, dialog } = parts(page);
        await step(tool("More ways to add connections"));
        await step(item("Import connections from another client…"), { dx: 0.6 });
        await step(button(dialog, "Import from DBeaver"));
        const what = [dialog.getByRole("group", { name: "Folder" }), dialog.getByRole("group", { name: "Passwords" })];
        await show(what, { tight: true, ...await within(dialog, what) });
      },
    },

    // The other pages about connections.
    "engines-atlas": form(null, (page) => label(page, "Host"), { engine: "MongoDB" }),
    "engines-firestore": form(null, (page) => [label(page, "Emulator address"), label(page, "Service account key or access token")], { engine: "Firestore" }),
    "engines-standard-sql": form("Options", (page) => page.getByRole("group", { name: "Safety" }), { engine: "Arrow Flight SQL" }),
    "engines-h2": form(null, (page) => [button(page, "Browse…"), button(page, "New database…")], { engine: "H2 (through JDBC)" }),

    // Sharing connections with a team.
    "team-variables": {
      files: { "personal/connections/invoices.toml": connection("Invoices").replace('user = "shop"', 'user = "${user.db_user}"') },
      act: async ({ page, step, show }) => {
        const { row, dialog } = parts(page);
        await step(row("Invoices"), { twice: true, dx: 0.45 });
        const box = dialog.getByRole("textbox", { name: "db_user" });
        await box.waitFor();
        await sleep(300);
        await show([dialog.getByText("${user.db_user}"), box], { area: dialog, dx: 0.5 });
      },
    },
    "team-certificate": form("SSL", (page) => [label(page, "Client certificate (PEM)"), label(page, "Client key (PEM)")]),
    "team-cloud-token": form("Main", (page) => label(page, "Method"), {
      after: async ({ sleep }, dialog) => {
        await label(dialog, "Method").locator("select").selectOption({ label: "Cloud token (IAM)" });
        await sleep(500);
      },
    }),
    "team-folders": {
      act: async ({ page, step, show }) => {
        const { tool, item } = parts(page);
        await step(tool("Open…"));
        await show(item("Add folder…"), { dx: 0.6 });
      },
    },
    "trust-review": {
      files: {
        "personal/trusted-workspaces.toml": null,
        "shop/.spelaion/tunnels/office.toml": 'schema_version = 1\n\n[before]\nprogram = "tailscale"\nargs = ["up"]\n\n[[hops]]\nhost = "bastion.internal"\nuser = "deploy"\n',
      },
      act: async ({ page, step, show }) => {
        const { tool, dialog } = parts(page);
        await step(tool("Review and trust"));
        await show(button(dialog, "Trust"), { area: dialog });
      },
    },
    "trust-changes": {
      files: { "shop/.spelaion/connections/production/billing.toml": 'schema_version = 1\nname = "Billing"\nengine = "mysql"\nhost = "billing-eu.internal"\nport = 3306\nuser = "shop"\ndatabase = "billing"\nenv = "prod"\n' },
      act: async ({ page, step, show }) => {
        const { row, dialog } = parts(page);
        await step(row("Billing"), { twice: true, dx: 0.45 });
        const accept = button(dialog, "Accept the change");
        await accept.waitFor();
        await sleep(300);
        await show(accept, { area: dialog });
      },
    },

    // Schema explorer.
    "explorer-plug": {
      before: async ({ page }) => {
        await parts(page).open("Orders", "public");
      },
      act: async ({ page, press, show, sleep }) => {
        await show(parts(page).tool("Show only connected connections"), { area: [48, 8, 290, 300] });
        await press();
        await gone(page);
        await sleep(450);
      },
    },
    "explorer-drop": {
      before: async ({ page }) => {
        const { open } = parts(page);
        await open("Orders", "public");
        await open("public", "Tables");
        await open("Tables", "orders");
      },
      act: async ({ page, step, show, over, sleep }) => {
        const { row, item } = parts(page);
        await step(row("orders"), { button: "right", dx: 0.45 });
        // The menu is taller than its room: the wheel brings its last item.
        await over(item("Copy name"), { dx: 0.4 });
        for (let turns = 0; turns < 5; turns++) { await page.mouse.wheel(0, 30); await sleep(60); }
        await sleep(200);
        const menu = await page.getByRole("menu").boundingBox();
        await show(item("Drop…"), { area: [48, menu.y + menu.height - 330, menu.x + menu.width - 48, 330], dx: 0.4 });
      },
    },
    "explorer-filter": {
      before: async ({ page }) => {
        await parts(page).open("Orders", "public");
      },
      act: async ({ page, press, type, show, sleep }) => {
        await show(page.getByPlaceholder("Name, tag, type or host").locator(".."), { area: [48, 8, 290, 300], dx: 0.62, dy: 0.5 });
        await press();
        await type("ord", 110);
        await gone(page);
        await sleep(600);
      },
    },
    "explorer-new-schema": menu("Orders", "New schema…", { before: ({ open }) => open("Orders", "public") }),
    "explorer-recent": {
      before: async ({ page, sleep }) => {
        const { row } = parts(page);
        for (const [n, name] of ["Orders dev", "Orders"].entries()) {
          await row(name).last().locator(".twisty").click();
          await row("public").nth(n).waitFor();
        }
        await row("Orders").nth(1).waitFor();
        await sleep(300);
      },
      act: async ({ page, show }) => {
        const { row } = parts(page);
        const recent = row("Recent connections");
        await show([recent, row("Orders").first(), row("Orders dev").first()], { area: [48, 8, 290, 300], dx: 0.62, dy: 0.9 });
      },
    },
    "explorer-sort": {
      act: async ({ page, step, show }) => {
        await step(parts(page).tool("Settings"));
        const settings = page.getByRole("dialog");
        await step(settings.getByRole("button", { name: "Explorer", exact: true }), { dx: 0.5 });
        const check = (name) => settings.locator("label", { hasText: new RegExp(`^${name}$`) });
        await show([settings.getByText("Order", { exact: true }), check("Sort alphabetically"), check("Ignore case"), check("Folders first")], { area: [240, 110, 620, 380], phone: [440, 110, 540, 580], tight: true, dx: 0.95 });
      },
    },

    // Filtering what the explorer shows.
    "filters-connection": menu("Orders dev", "Configure filters…", { up: 130, high: 350, before: ({ open }) => open("Orders dev", "public") }),
    "filters-folder": menu("Tables", "Configure filter…", { before: tables }),
    "filters-hide": menu("orders", "Hide orders", { before: tables }),
    "filters-remove": {
      before: async ({ page }) => {
        const { row, item } = parts(page);
        await tables(parts(page));
        await row("products").click({ button: "right" });
        await item("Hide products").click();
        await row("products").waitFor({ state: "detached" });
        await sleep(400);
      },
      act: async ({ page, step, show }) => {
        const { row, item, dialog } = parts(page);
        await step(row("Tables"), { button: "right", dx: 0.45 });
        await step(item("Configure filter…"));
        await show(button(dialog, "Show everything"), { area: dialog });
      },
    },
    "filters-server-side": setting("Explorer", (page) => label(page, "Use server-side filters")),

    // Opening table data and generating SQL.
    "table-data-open": {
      before: ({ page }) => tables(parts(page)),
      act: async ({ page, step, show }) => {
        const { row, tab } = parts(page);
        await step(row("orders"), { twice: true, dx: 0.45 });
        await tab.locator(".grid-copy text").first().waitFor();
        await sleep(400);
        await show(tab.getByRole("form", { name: "Rows of orders" }), { area: [340, 8, 898, 450], phone: [345, 40, 380, 316], dx: 0.35 });
      },
    },
    "table-data-sql": {
      before: ({ page }) => tables(parts(page)),
      act: async ({ page, step, show, over, sleep }) => {
        const { row, item } = parts(page);
        await step(row("orders"), { button: "right", dx: 0.45 });
        await over(item("Copy name"), { dx: 0.4 });
        await bring({ page, to: async () => {}, sleep }, item("Generate SQL"), 20);
        await step(item("Generate SQL"));
        await show([item("Generate SELECT"), item("Generate DELETE … USING")], { dx: 0.7, dy: 0.12 });
      },
    },
    "table-data-ddl": {
      before: ({ page }) => tables(parts(page)),
      act: async ({ page, step, show, over, sleep }) => {
        const { row, item } = parts(page);
        await step(row("orders"), { button: "right", dx: 0.45 });
        await over(item("Copy name"), { dx: 0.4 });
        await bring({ page, to: async () => {}, sleep }, item("Generate SQL"), 20);
        await step(item("Generate SQL"));
        await show(item("Generate DDL"));
      },
    },

    // Searching names and data.
    "search-names": {
      before: ({ page }) => tables(parts(page)),
      act: async ({ page, step, show, press, type, sleep }) => {
        await step(parts(page).tool("Search"));
        const side = page.getByRole("complementary", { name: "Search" });
        await show([side.getByRole("searchbox"), side.getByRole("radiogroup")], { area: [0, 0, 420, 300], dx: 0.5, dy: 0.2 });
        await press();
        await type("cust", 110);
        await sleep(700);
      },
    },
    "search-data": {
      before: ({ page }) => tables(parts(page)),
      act: async ({ page, step, show, click, type, sleep }) => {
        await step(parts(page).tool("Search"));
        const side = page.getByRole("complementary", { name: "Search" });
        await step(side.getByRole("radiogroup").getByText("Data", { exact: true }));
        await show(side.getByRole("searchbox").first(), { area: [0, 0, 420, 440], phone: [48, 0, 290, 316], dx: 0.5, dy: 0.5 });
        await click(side.getByRole("searchbox").first());
        await type("Karst", 90);
        await sleep(500);
      },
    },

    // ER diagrams.
    "diagrams-open": menu("public", "ER diagram", { before: ({ open }) => open("Orders dev", "public") }),
    ...(() => {
      const diagram = async ({ page }) => {
        const { open, row, item, tab } = parts(page);
        await open("Orders dev", "public");
        await row("public").click({ button: "right" });
        await item("ER diagram").click();
        await tab.locator(".er-node").nth(2).waitFor();
        await sleep(900);
      };
      const bar = (page) => parts(page).tab.getByRole("toolbar", { name: "Diagram options" });
      return {
        "diagrams-columns": {
          before: diagram,
          act: ({ page, show }) => show([bar(page).getByRole("radiogroup"), label(bar(page), "Comments")], { area: [340, 40, 890, 420] }),
        },
        "diagrams-table": {
          before: diagram,
          act: async ({ page, step, show }) => {
            const { tab, item } = parts(page);
            await step(tab.locator(".er-title", { hasText: /^orders$/ }), { button: "right" });
            await item("Focus on this table").waitFor();
            await show([item("Focus on this table"), item("Open structure")], { dy: 0.3 });
          },
        },
        "diagrams-note": {
          before: diagram,
          act: ({ page, show }) => show(button(parts(page).tab, "Add note"), { area: [340, 40, 640, 390], phone: [560, 40, 380, 316] }),
        },
        "diagrams-save": {
          before: diagram,
          act: ({ page, show }) => show(button(parts(page).tab, "Save"), { area: [700, 40, 530, 330] }),
        },
      };
    })(),

    // Editing data in a table.
    "editing-cell": {
      before: (go) => data(go, "customers"),
      act: async ({ page, step, show, type, sleep }) => {
        const { cell } = parts(page);
        const country = cell("Portugal");
        await step(country, { twice: true });
        await sleep(200);
        const box = await country.boundingBox();
        await show([box.x - 6, box.y - 6, 118, 24], { area: [340, 40, 640, 400] });
        await page.keyboard.press("Control+a");
        await type("Spain", 80);
        await page.keyboard.press("Enter");
        await sleep(500);
      },
    },
    "editing-rows": {
      before: (go) => data(go, "customers"),
      act: ({ page, show }) => show(parts(page).tab.getByRole("group", { name: "Row actions" }), { area: [345, 480, 560, 275] }),
    },
    "editing-apply": {
      before: async (go) => {
        const { page } = go;
        await data(go, "customers");
        await parts(page).cell("Portugal").click({ force: true });
        await page.keyboard.press("F2");
        await page.keyboard.press("Control+a");
        await page.keyboard.insertText("Spain");
        await page.keyboard.press("Enter");
        await sleep(400);
      },
      act: async ({ page, show }) => {
        const { button } = parts(page);
        await show([button("Discard"), button("Save changes")], { area: [680, 420, 560, 335], dx: 0.4 });
      },
    },
    "editing-pick": {
      before: (go) => data(go),
      act: async ({ page, step, show }) => {
        const { tab, cell } = parts(page);
        await step(cell("39"), { dx: 0.4 });
        await step(tab.getByRole("button", { name: "Cell value panel" }));
        const pick = tab.getByRole("searchbox", { name: "Search customers" });
        await pick.waitFor();
        await sleep(400);
        await show(pick, { area: [770, 130, 440, 520], phone: [780, 330, 380, 300] });
      },
    },

    // Running SQL.
    "editor-run": {
      before: (go) => query(go, BY_COUNTRY),
      act: async ({ page, show, press, sleep }) => {
        const { button, tab } = parts(page);
        await show([button("Run statement"), button("Run script")], { area: [340, 45, 800, 490], phone: [345, 45, 380, 316], dy: 0.25 });
        await press();
        await tab.locator(".grid-copy text").first().waitFor();
        await sleep(600);
      },
    },
    "editor-keyword-case": setting("Editor", (page) => label(page, "Keyword case")),
    "editor-find": {
      before: (go) => query(go, BY_COUNTRY),
      act: async ({ page, show, type, sleep }) => {
        const { tab } = parts(page);
        await page.keyboard.press("Control+f");
        // The box grows with the number of matches: it is marked once it has them.
        await type("total", 90);
        await sleep(300);
        await show(tab.getByRole("search", { name: "Find and replace" }), { area: [660, 40, 575, 330], phone: [820, 40, 400, 316], dx: 0.5, dy: 1.6 });
      },
    },
    "editor-go-to-line": {
      before: (go) => query(go, BY_COUNTRY),
      act: async ({ page, show, type, sleep }) => {
        const { tab } = parts(page);
        await page.keyboard.press("Control+Alt+g");
        await show(tab.locator(".cm-goto-line"), { tight: true, dy: 1.8 });
        await type("4", 90);
        await sleep(400);
      },
    },
    "editor-on-error": {
      before: (go) => query(go, BY_COUNTRY),
      act: async ({ page, step, show }) => {
        const { button, dialog } = parts(page);
        await step(button("Run options"));
        await show(dialog.getByRole("group", { name: "When a statement fails" }), { tight: true });
      },
    },
    "editor-placeholders": {
      before: (go) => query(go, "SELECT * FROM orders\nWHERE customer_id = :customer AND status = :status;"),
      act: async ({ page, step, show }) => {
        const { button, dialog } = parts(page);
        await step(button("Run statement"));
        const [customer, status] = [":customer", ":status"].map((name) => dialog.getByRole("textbox", { name }));
        await customer.waitFor();
        await sleep(300);
        await show([dialog.getByText(":customer", { exact: true }), customer, status], { area: dialog, dx: 0.6 });
      },
    },

    // Tabs and .sql files.
    "tabs-menu": {
      before: (go) => query(go, BY_COUNTRY),
      act: async ({ page, step, show }) => {
        await step(page.locator(".tabbar [role=tab]").first(), { button: "right", dx: 0.4 });
        const { item } = parts(page);
        await show([item("Rename"), item("Close all")], { area: [340, 0, 520, 450], phone: [345, 0, 380, 316], dx: 0.62, dy: 0.05 });
      },
    },
    "tabs-open-file": {
      act: async ({ page, step, show }) => {
        const { tool, item } = parts(page);
        await step(tool("Open a file or a recent one"));
        await show(item("Open file…"), { area: [780, 0, 460, 280] });
      },
    },
    "tabs-reconnect": setting("Editor", (page) => label(page, "Reconnect the last connections at startup")),

    // Confirmations before risky statements.
    "confirmations-ask": {
      before: (go) => query(go, "DELETE FROM orders;", { on: "Orders" }),
      act: async ({ page, step, show }) => {
        const { button: find, dialog } = parts(page);
        await step(find("Run statement"));
        const cancel = button(dialog, "Cancel");
        await cancel.waitFor();
        await sleep(300);
        await show([cancel, button(dialog, "Run anyway")], { area: dialog, dx: 0.42, dy: 0.95 });
      },
    },
    "confirmations-dont-ask": {
      before: (go) => query(go, "UPDATE orders SET status = 'paid' WHERE id = 1042;", { on: "Orders" }),
      act: async ({ page, step, show }) => {
        const { button: find, dialog } = parts(page);
        await step(find("Run statement"));
        const never = button(dialog, "Run, and don't ask again on Production");
        await never.waitFor();
        await sleep(300);
        await show(never, { area: dialog, dx: 0.9, dy: 0.95 });
      },
    },
    "confirmations-type": typeOf("Production", "Don't ask me before data changes"),
    "confirmations-commit": {
      before: async (go) => {
        const { button: find, dialog } = parts(go.page);
        await query(go, "UPDATE orders SET status = status WHERE id = 1042;", { on: "Orders" });
        await find("Run statement").click();
        await button(dialog, "Run anyway").click();
        await find("Commit").waitFor();
        // With the side panel, Rollback is out of the window's right side.
        await go.page.getByRole("button", { name: "Hide side panel" }).first().click();
        await sleep(500);
      },
      act: async ({ page, show }) => {
        const { button: find } = parts(page);
        await show([find("Commit"), find("Rollback")], { area: [580, 40, 650, 370] });
      },
    },
    "confirmations-no-wait": typeOf("Production", "Don't make my writes wait for Commit"),

    // Choosing the database of a tab.
    "databases-mysql": {
      act: async ({ page, step, show }) => {
        const { tool, tab } = parts(page);
        await step(tool("New query (Ctrl+T)"));
        await tab.getByRole("combobox", { name: "Connection" }).selectOption({ label: "Billing (mysql, Production)" });
        await show(tab.getByRole("button", { name: "Connect to choose database" }), { area: [340, 0, 640, 330] });
      },
    },
    "databases-postgres": {
      files: { "personal/connections/reports.toml": connection("Reports", 'env = "dev"\nall_databases = true\n') },
      act: async ({ page, step, show, sleep }) => {
        const { row, tab } = parts(page);
        await step(row("Reports").last(), { twice: true, dx: 0.45 });
        const databases = tab.getByRole("combobox", { name: "Database" });
        await databases.waitFor();
        await sleep(300);
        await show(databases, { area: [340, 0, 640, 330] });
        await databases.selectOption({ label: "postgres" });
        await until(page, () => /Connected/.test(document.querySelector(".tab-panel:not([hidden])").textContent));
        await sleep(700);
      },
    },

    // SQL notebooks.
    "notebooks-new": {
      act: async ({ page, step, show }) => {
        const { tool, item } = parts(page);
        await step(tool("Open a file or a recent one"));
        await show(item("New notebook"), { area: [780, 0, 460, 280] });
      },
    },
    "notebooks-run": {
      before: (go) => notebook(go),
      act: async ({ page, show, press, sleep }) => {
        const { tab } = parts(page);
        await show(tab.getByRole("button", { name: "Run cell_1" }), { area: [660, 50, 575, 330] });
        await press();
        await tab.locator(".grid-copy text").first().waitFor();
        await sleep(600);
      },
    },
    "notebooks-sql": {
      before: (go) => notebook(go),
      act: async ({ page, step, show }) => {
        const { tab, item } = parts(page);
        await step(tab.getByRole("button", { name: "Cell actions" }).first());
        await show(item("Show the SQL that runs"));
      },
    },
    "notebooks-schema": {
      before: (go) => notebook(go, true),
      act: ({ page, show }) => show(parts(page).tab.getByRole("combobox", { name: "Schema" }), { area: [340, 40, 640, 330] }),
    },
    "notebooks-variables": {
      before: (go) => notebook(go),
      act: ({ page, show }) => show(button(parts(page).tab, "Variables…"), { area: [660, 50, 575, 330] }),
    },
    "notebooks-pages": {
      before: (go) => notebook(go, true),
      act: async ({ page, show }) => {
        const { tab, button: find } = parts(page);
        await show([tab.getByRole("group", { name: "Pages" }).last(), find("Count"), find("Load every row…")], { area: [640, 180, 590, 380] });
      },
    },

    // Working with results.
    "results-copy": {
      before: rows,
      act: async ({ page, step, show }) => {
        const { cell, item } = parts(page);
        await step(cell(/^Spain$/), { button: "right" });
        const copy = page.getByRole("menuitem", { name: "Copy", exact: true });
        await step(copy);
        await show([item("Copy as CSV"), item("Copy as SQL INSERT")]);
      },
    },
    "results-export": {
      before: rows,
      act: async ({ page, show, press, sleep }) => {
        await show(parts(page).button("Export…"), { area: [660, 330, 575, 330] });
        await sleep(200);
      },
    },
    "results-columns": {
      before: rows,
      act: async ({ page, step, show }) => {
        const { cell, item } = parts(page);
        await step(cell(/^orders$/), { button: "right" });
        await show([item("Hide orders"), item("Freeze first column")]);
      },
    },
    "results-filter": {
      before: rows,
      act: async ({ page, show, press, type, sleep }) => {
        const { tab } = parts(page);
        await show(tab.getByRole("searchbox", { name: "Filter rows" }), { area: [660, 360, 575, 350] });
        await press();
        await type("ma", 110);
        await sleep(600);
      },
    },
    "results-filter-cell": {
      before: rows,
      act: async ({ page, step, show }) => {
        const { cell, item } = parts(page);
        await step(cell(/^Spain$/), { button: "right" });
        await step(page.getByRole("menuitem", { name: "Filter", exact: true }));
        await show([item("country = 'Spain'"), item("Custom filter…")]);
      },
    },
    "results-panel": {
      before: rows,
      act: async ({ page, step, show, press, sleep }) => {
        const { cell, tab } = parts(page);
        await step(cell(/^Spain$/));
        await show(tab.getByRole("button", { name: "Cell value panel" }), { area: [660, 370, 580, 350] });
        await press();
        await tab.getByRole("complementary", { name: "Cell value" }).waitFor();
        await sleep(500);
      },
    },

    // Watching the server.
    "server-open": {
      act: async (go) => {
        const page = await monitor(go);
        await go.show(page.getByRole("radiogroup", { name: "View" }), { area: [340, 0, 640, 390] });
      },
    },
    "server-processes": {
      before: async () => { sessions.start(); busy = true; await sleep(1800); },
      act: async (go) => {
        const page = await monitor(go);
        await go.step(page.locator("tbody tr", { hasText: "Lock" }).first(), { dx: 0.3 });
        await go.show([button(page, "Cancel query"), button(page, "End connection")], { area: [660, 400, 580, 360] });
      },
    },
    "server-locks": {
      before: async () => { sessions.start(); busy = true; await sleep(1800); },
      act: async (go) => {
        const page = await monitor(go, "Locks");
        await go.show(page.getByRole("region", { name: "Who blocks whom" }), { area: [340, 0, 640, 390] });
      },
    },
    "server-settings": {
      act: async (go) => {
        const page = await monitor(go, "Settings");
        await go.show(page.getByRole("searchbox"), { area: [340, 0, 700, 430], phone: [345, 0, 380, 316] });
        await go.press();
        await go.type("work_mem", 90);
        await sleep(600);
      },
    },
    "server-statistics": {
      before: async ({ page }) => {
        const { open } = parts(page);
        await tables(parts(page));
        await open("orders", "Columns");
        await sleep(300);
      },
      act: async ({ page, step, show }) => {
        const { row } = parts(page);
        await step(row("Columns").first(), { twice: true, dx: 0.45 });
        const facts = page.getByRole("region", { name: "Columns of orders" }).locator("dl").first();
        await facts.waitFor();
        await sleep(300);
        await show(facts, { tight: true, area: [340, 40, 640, 330] });
      },
    },

    // Saved queries and query history.
    "saved-save": {
      before: (go) => query(go, BY_COUNTRY),
      act: async ({ page, step, show }) => {
        const { button: find, item } = parts(page);
        await step(find("More actions"));
        await show(item("Save"));
      },
    },
    "saved-list": {
      before: async (go) => {
        const { dialog } = parts(go.page);
        await query(go, BY_COUNTRY);
        await go.page.keyboard.press("Control+s");
        await dialog.getByRole("textbox").first().fill("Revenue by country");
        await button(dialog, "Save").click();
        await dialog.waitFor({ state: "detached" });
        await sleep(300);
      },
      act: async ({ page, step, show }) => {
        await step(parts(page).tool("Saved queries"));
        const panel = page.getByRole("complementary", { name: "Saved queries" });
        await show(button(panel, "Open"), { area: [690, 130, 550, 340], phone: [855, 170, 380, 316] });
      },
    },
    "history-open": {
      before: async (go) => {
        await query(go, BY_COUNTRY, { run: true });
        await query(go, "SELECT status, count(*) FROM orders GROUP BY status;", { run: true });
      },
      act: async ({ page, step, show }) => {
        await step(parts(page).tool("Query history"));
        const panel = page.getByRole("complementary", { name: "Query history" });
        await show(button(panel, "Open in new tab").first(), { area: [690, 200, 550, 340], phone: [855, 230, 380, 316] });
      },
    },
    "history-off": {
      act: async (go) => {
        const { row, item, dialog } = parts(go.page);
        await go.step(row("Orders dev").last(), { button: "right", dx: 0.45 });
        await go.step(item("Edit…"));
        await go.step(dialog.getByRole("tab", { name: "Options", exact: true }), { dx: 0.5 });
        const save = label(dialog, "Save query history");
        await bring(go, save, 6);
        await go.show(save, { tight: true, dy: 0.95, ...await within(dialog, save) });
      },
    },

    // Saved tasks.
    "tasks-save": {
      before: rows,
      act: async ({ page, step, show }) => {
        const { button: find, dialog } = parts(page);
        await step(find("Export…"));
        await step(dialog.getByRole("radio", { name: "Every row: run the query again" }));
        await show(button(dialog, "Save as task…"), { area: dialog });
      },
    },
    "tasks-view": {
      before: async (go) => {
        const { button: find, dialog } = parts(go.page);
        await rows(go);
        await find("Export…").click();
        await dialog.getByRole("radio", { name: "Every row: run the query again" }).click();
        await button(dialog, "Save as task…").click();
        for (const [name, text] of [["Name", "Weekly revenue"], ["Folder", "Reports"], ["Save files to", "D:\\reports"]]) await dialog.getByRole("textbox", { name, exact: true }).fill(text);
        await button(dialog, "Save task").click();
        await button(dialog, "Done").click();
        await go.page.keyboard.press("Escape");
        await dialog.waitFor({ state: "detached" });
      },
      act: async ({ page, step, show }) => {
        await step(parts(page).tool("Tasks"));
        const tasks = page.getByRole("region", { name: "Tasks", exact: true });
        await show(button(tasks, "Run"), { area: [390, 60, 850, 440], phone: [848, 90, 380, 316] });
      },
    },

    // For AI agents.
    "agents-read-only": security((page) => label(page, "Every agent is read-only")),
    "agents-set-up": {
      act: async (go) => {
        const page = await server(go);
        await go.show(button(page.getByRole("group", { name: "Claude Desktop" }), "Install configuration"), { area: [60, 0, 640, 390], phone: [250, 130, 380, 316] });
      },
    },
    "agents-output": security((page) => [label(page, "JSON"), label(page, "TOON")]),
    "activity-open": {
      files: REPORTS,
      before: calls,
      act: async (go) => {
        const { tool } = parts(go.page);
        await go.step(tool("MCP server"));
        const tab = go.page.getByRole("radiogroup", { name: "MCP server sections" }).getByText("Activity", { exact: true });
        await go.show(tab, { area: [60, 0, 800, 490], phone: [60, 20, 380, 316] });
        await go.press();
        await go.page.getByRole("table", { name: "Events" }).waitFor();
        await sleep(500);
      },
    },
    "activity-editor": {
      files: REPORTS,
      before: calls,
      act: async (go) => {
        const page = await server(go, "Activity");
        const open = button(page.locator("tr", { hasText: "SELECT status" }).first(), "Open in editor");
        // Its row is lower the more calls the clips before have left.
        const { x, y } = await open.boundingBox();
        await go.show(open, { area: [x - 80, y - 220, 720, 330], phone: [x - 60, y - 190, 380, 316] });
      },
    },
    "activity-refused": {
      files: REPORTS,
      before: calls,
      act: async (go) => {
        const page = await server(go, "Activity");
        const status = page.getByRole("combobox", { name: "Status" });
        await go.show(status, { area: [440, 90, 700, 430], phone: [700, 110, 380, 316] });
        await status.selectOption({ label: "Refused: function not on the list" });
        await sleep(500);
      },
    },
    "approvals-type": typeOf("Production", "Approve each write from AI agents"),
    "approvals-dialog": {
      files: REPORTS,
      before: calls,
      act: async ({ page, show }) => {
        const { dialog } = parts(page);
        ask();
        const deny = button(dialog, "Deny");
        await deny.waitFor();
        await sleep(400);
        const { x, y, width, height } = await dialog.boundingBox();
        await show([deny, button(dialog, "Approve")], { area: [x - 14, y - 14, width + 28, height + 28] });
      },
    },
    "approvals-waiting": {
      files: REPORTS,
      before: async (go) => {
        const { dialog } = parts(go.page);
        await calls(go);
        ask();
        await button(dialog, "Close dialog").click();
        await dialog.waitFor({ state: "detached" });
      },
      act: async (go) => {
        const page = await server(go, "Activity");
        await go.show([button(page, "Deny"), button(page, "Approve")], { area: [580, 60, 640, 330] });
      },
    },
    "approvals-settings": security((page) => label(page, "Ask me to approve every agent's write")),
    "functions-add": form("Options", (page) => label(page, "Functions agents may call")),

    // Settings.
    "settings-open": {
      act: async ({ page, show, press, sleep }) => {
        await show(parts(page).tool("Settings"), { area: [0, 470, 576, 290] });
        await press();
        await parts(page).dialog.waitFor();
        await sleep(600);
      },
    },
  },
});
