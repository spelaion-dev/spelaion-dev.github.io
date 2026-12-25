// Records SpelaionSSH: a connection through two hops, its files, one command in four servers, and
// what an AI agent asks to run. `--dry` rehearses it with pictures.
import { DRY, hand, recorder, sleep, take, until } from "./lib.mjs";
import { agent, open } from "./open-ssh.mjs";

const WEB = ["web-01", "web-02", "web-03", "web-04"];

await take("ssh", open, async ({ page, env }) => {
  const row = (name) => page.locator("[role=treeitem]", { hasText: new RegExp(`^${name}`) }).first();
  await row("web").waitFor();
  await row("databases").click();
  await row("db-main").waitFor();
  await row("web").click();
  await row("web-01").waitFor();
  await sleep(300);
  const claude = await agent(env);

  const panel = page.locator(".tab-panel:not([hidden])");
  const terminal = panel.locator(".xterm-screen").first();
  const { to, over, click, type } = hand(page);
  /** Every terminal in sight waits at its prompt. */
  const prompt = () => until(page, () =>
    [...document.querySelectorAll(".tab-panel:not([hidden]) .xterm-rows")].every((rows) =>
      /[$#] *$/.test([...rows.children].map((line) => line.textContent.trimEnd()).filter(Boolean).at(-1) ?? "")));
  const enter = async (command, ms = 55) => { await type(command, ms); await sleep(250); await page.keyboard.press("Enter"); };
  const choose = async (text) => {
    const item = page.locator("[role=menuitem]", { hasText: text }).first();
    await item.waitFor();
    await sleep(350);
    await click(item);
  };

  await page.mouse.move(640, 560);
  const { log, shot, chapter, look, still, save } = await recorder(page, "ssh");
  try {
    await chapter("connect");
    await look(0, 60);
    await sleep(600);
    await click(row("web-01"), { twice: true });
    await look(740, 120);
    if (DRY) await shot();
    await page.locator(".xterm-rows").first().waitFor();
    await prompt();
    await sleep(350);
    await look(330, 0);
    await sleep(1200);
    await still();

    await chapter("work");
    await look(330, 0);
    const tab = await page.locator("[role=tab][aria-selected=true]").first().boundingBox();
    await to(tab.x + 40, tab.y + tab.height / 2);
    await page.mouse.click(tab.x + 40, tab.y + tab.height / 2, { button: "right" });
    await sleep(250);
    await choose("Show files");
    await page.locator(".files-row").first().waitFor();
    await look(735, 0);
    await sleep(900);
    await click(panel.locator(".files-bar").getByText("Follow the terminal"));
    await sleep(500);
    await shot();
    await click(terminal, { dx: 0.4 });
    await look(330, 0);
    await enter("cd /srv/shop");
    await sleep(250);
    await look(735, 0);
    await sleep(1700);
    await look(330, 0);
    await enter("ls releases");
    await prompt();
    await sleep(1700);
    await still();

    await chapter("repeat");
    await look(0, 60);
    await over(row("web"));
    await row("web").click({ button: "right", position: { x: 60, y: 10 } });
    await choose("typing into all");
    await until(page, (n) => document.querySelectorAll(".tab-panel:not([hidden]) .xterm-rows").length === n, WEB.length);
    await look(330, 60);
    await prompt();
    await sleep(900);
    await shot();
    await click(terminal, { dy: 0.6 });
    await sleep(200);
    await enter("readlink /srv/shop/current", 60);
    await sleep(2400);
    await still();

    await chapter("approve");
    await look(330, 0);
    await click(page.locator("[role=tab]", { hasText: "web-01" }).first());
    await sleep(700);
    const answer = claude.call("run_command", { connection: "web/web-01", command: "sudo nginx -s reload" });
    const card = page.locator(".approval-card");
    await card.waitFor();
    await look(655, 18, 580);
    await sleep(400);
    await still();
    await sleep(2100);
    await click(card.locator("button", { hasText: "Approve" }).first());
    const { isError, content } = await answer;
    if (isError) throw new Error(`the agent's command failed: ${content.map((part) => part.text).join("")}`);
    await sleep(1600);
    await shot();
    await chapter("end");
    await sleep(100);
    await save();
    log("done");
  } finally {
    claude.close();
  }
});
