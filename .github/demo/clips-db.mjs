// The clips of SpelaionDB's docs: `node clips-db.mjs` records them all, and `node clips-db.mjs
// explorer-plug` only that one. `--dry` rehearses them with pictures. .github/docs-site/clips-db.json says where
// each one goes.
import { clips } from "./clips.mjs";
import { sleep } from "./lib.mjs";
import { copyGrid, open, settle } from "./open-db.mjs";

/** The parts of the window more than one clip needs. */
const parts = (page) => ({
  row: (name) => page.locator("[role=treeitem]").filter({ has: page.locator(".label", { hasText: new RegExp(`^${name}$`) }) }),
  tool: (name) => page.getByRole("button", { name, exact: true }),
  item: (name) => page.getByRole("menuitem").filter({ hasText: name }).first(),
  /** Opens a row of the tree, unless it is, and waits for one of those inside. */
  open: async (name, inside) => {
    const { row } = parts(page);
    if (!await row(inside).isVisible()) await row(name).last().locator(".twisty").click();
    await row(inside).first().waitFor();
  },
});

/** What a filter left out of the tree: if it is still there, the filter did nothing. */
const gone = (page) => parts(page).row("Cache").waitFor({ state: "detached" });

let settled = false;
await clips("db", {
  open,
  ready: async (page) => {
    // The first time, the app has to be put in English and the folder trusted.
    if (!settled) await settle(page);
    settled = true;
    // What another clip left on.
    const connection = page.locator(".connection-row").first();
    const all = page.getByRole("button", { name: "Show all", exact: true });
    await connection.or(all).waitFor();
    if (await all.isVisible()) await all.click();
    await connection.waitFor();
    await copyGrid(page);
    await sleep(300);
  },
  // By page of the guide.
  list: {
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
    "explorer-new-schema": {
      before: async ({ page }) => {
        await parts(page).open("Orders", "public");
      },
      act: async ({ page, step, show }) => {
        const { row, item } = parts(page);
        await step(row("Orders").last(), { button: "right", dx: 0.45 });
        const option = item("New schema…");
        await option.waitFor();
        const { y } = await option.boundingBox();
        await show(option, { area: [48, y - 190, 420, 330], dx: 0.6 });
      },
    },
    "explorer-recent": {
      before: async ({ page, sleep }) => {
        const { open, row } = parts(page);
        await open("Orders dev", "public");
        await open("Orders", "public");
        await row("Recent connections").waitFor();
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
  },
});
