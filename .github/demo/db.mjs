// Records SpelaionDB: write a query, run it, read its plan, and the question before a DELETE
// without WHERE. `--dry` rehearses it with pictures.
import { hand, recorder, sleep, take } from "./lib.mjs";
import { copyGrid, open, settle } from "./open-db.mjs";

await take("db", open, async ({ page }) => {
  await settle(page);
  await copyGrid(page);

  const orders = page.locator('.connection-row:has-text("Orders") > .label', { hasText: /^Orders$/ });
  const dialog = page.getByRole("dialog");
  const panel = page.locator(".tab-panel:not([hidden])");
  const editor = panel.locator(".cm-content");
  const runButton = panel.locator(".editor-action-run").first();
  const { to, over, press, click, type } = hand(page);
  const key = (name) => page.keyboard.press(name);
  /** A whole line, with the suggestions closed. */
  const line = async (text, ms) => { await type(text, ms); await key("Escape"); await key("Enter"); };

  await page.mouse.move(640, 560);
  const { log, shot, chapter, look, still, save } = await recorder(page, "db");

  await chapter("write");
  await look(0, 60);
  await sleep(500);
  await click(orders, { twice: true });
  await page.locator(".status-connected").first().waitFor();
  await editor.click();
  await look(340, 0);
  await sleep(350);
  await shot();
  await line("SELECT c.country, count(*) AS orders,");
  await line("  sum(o.total) AS total");
  await line("FROM orders AS o");
  await type("JOIN cu", 80); // The table is suggested, and Enter takes it.
  await sleep(700);
  await still();
  await key("Enter");
  await sleep(500);
  await line(" AS c");
  await line("  ON c.id = o.customer_id");
  await key("Home");
  await type("WHERE o.created_at >= '2026-01-01", 30);
  await key("End");
  await key("Escape");
  await key("Enter");
  await line("GROUP BY c.country", 32);
  await type("ORDER BY total DESC;", 32);
  await key("Escape");
  await sleep(400);
  await shot();

  await chapter("run");
  await look(340, 60);
  await click(runButton);
  await panel.locator(".grid-canvas").waitFor();
  await sleep(900);
  await look(340, 120);
  await shot();
  const grid = await panel.locator(".grid-host").boundingBox();
  await to(grid.x + 230, grid.y + 38 + 24 * 2 + 12, 500); // A cell of the third row.
  await press();
  await sleep(1100);
  await still();

  await chapter("explain");
  await click(panel.locator(".editor-actions").getByRole("button", { name: "Explain query", exact: true }));
  await sleep(1300);
  await click(panel.getByRole("button", { name: "Tree & table" }));
  await sleep(900);
  await click(panel.locator('button[aria-label*="aximize"], button[title*="aximize"]').first());
  await sleep(900);
  await shot();
  await look(340, 80);
  await click(panel.getByRole("button", { name: /Seq Scan/ }).first());
  await sleep(900);
  await look(740, 80);
  await sleep(1900);
  await still();
  await sleep(300);

  await chapter("safeguard");
  await look(340, 0);
  await click(panel.locator('button[aria-label*="estore"], button[title*="estore"]').first());
  await sleep(500);
  await click(orders, { twice: true });
  await page.locator(".tabbar .tab", { hasText: "Query 2" }).waitFor();
  await panel.locator(".status-connected").waitFor();
  await sleep(400);
  await editor.click();
  await type("DELETE FROM orders;", 60);
  await key("Escape");
  await sleep(350);
  await shot();
  await click(runButton);
  await dialog.waitFor();
  await look(370, 0);
  await sleep(400);
  await still();
  await to(700, 470, 500);
  await sleep(2300);
  await over(dialog.getByRole("button", { name: "Cancel", exact: true }));
  await sleep(130);
  await press();
  await dialog.waitFor({ state: "detached" });
  await sleep(900);
  await chapter("end");
  await sleep(100);
  await save();
  log("done");
});
