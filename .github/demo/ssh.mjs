// Records SpelaionSSH: a connection through two hops, its files, one command in four servers, and
// what an AI agent asks to run. `--dry` rehearses it with pictures.
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { DRY, hand, here, program, recorder, sleep, start, take, temporary, until } from "./lib.mjs";

const exe = program("SPELAIONSSH_APP", "SpelaionSSH/spelaionssh-desktop.exe");
const WEB = ["web-01", "web-02", "web-03", "web-04"];

/** A person's folder with the demo's connections, hops, known hosts and one agent's access. */
function fill(personal, key) {
  for (const dir of ["ssh", "servers/web", "servers/databases", "tunnels"]) mkdirSync(join(personal, dir), { recursive: true });
  const write = (file, text) => writeFileSync(join(personal, file), text);
  const toml = (file, text) => write(file, `schema_version = 1\n\n${text}`);
  const signIn = `user = "deploy"\nauth = ["key"]\nidentity_file = '${key}'\n`;
  const server = (path, env) => toml(`servers/${path}.toml`,
    `name = "${path.split("/").pop()}"\nhost = "${path.split("/").pop()}"\n${signIn}env = "${env}"\ntunnel = "bastions"\n`);
  toml("ssh/settings.toml", '[appearance]\nlanguage = "en"\ntheme = "dark"\n\n[terminal]\nrenderer = "dom"\n');
  toml("ssh/agents.toml", '[[access]]\nserver = "web/web-01"\nrun_commands = true\napprove_in_app = true\n');
  toml("tunnels/bastions.toml", [["127.0.0.1", 25222], ["jump-eu", 22]]
    .map(([host, port]) => `[[hops]]\nhost = "${host}"\nport = ${port}\n${signIn}\n`).join(""));
  for (const name of WEB) server(`web/${name}`, "test");
  server("databases/db-main", "prod");
  server("databases/db-replica", "prod");
  server("build", "dev");
  const hostKey = readFileSync(join(here, "keys/hostkey.pub"), "utf8").trim().split(/\s+/).slice(0, 2).join(" ");
  write("known_hosts", ["[127.0.0.1]:25222", "jump-eu", ...WEB].map((host) => `${host} ${hostKey}\n`).join(""));
}

async function open() {
  const { dir, remove } = temporary();
  const personal = join(dir, "personal");
  const key = join(dir, "id_ed25519");
  copyFileSync(join(here, "keys/id_demo"), key);
  copyFileSync(join(here, "keys/id_demo.pub"), `${key}.pub`);
  fill(personal, key);
  const app = await start(exe, [], { personal, state: dir }).catch(async (error) => { await remove(); throw error; });
  return { ...app, close: async () => { await app.close(); await remove(); } };
}

/** An AI agent, as its program starts one: `<app> mcp`, over standard input and output. */
async function agent(env) {
  const child = spawn(exe, ["mcp"], { env, stdio: ["pipe", "pipe", "inherit"], windowsHide: true });
  const waiting = new Map();
  createInterface({ input: child.stdout }).on("line", (line) => {
    if (!line.trim()) return;
    const { id, result, error } = JSON.parse(line);
    waiting.get(id)?.(error ? Promise.reject(new Error(error.message)) : result);
  });
  let last = 0;
  const send = (message) => child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", ...message })}\n`);
  const ask = (method, params) => new Promise((done) => {
    waiting.set(++last, done);
    send({ id: last, method, params });
  });
  await ask("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude-code", version: "2.1" } });
  send({ method: "notifications/initialized" });
  return {
    call: (name, args) => ask("tools/call", { name, arguments: args }),
    close: () => { child.stdin.end(); child.kill(); },
  };
}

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
