// The clips of SpelaionSSH's docs: `node clips-ssh.mjs` records them all, and `node clips-ssh.mjs
// settings-updates` only that one. `--dry` rehearses them with pictures.
// .github/docs-site/clips-ssh.json says where each one goes. What they need besides the demo's
// servers is in clips-ssh-data.mjs.
import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { more, teamServer } from "./clips-ssh-data.mjs";
import { clips } from "./clips.mjs";
import { sleep, until } from "./lib.mjs";
import { agent, open } from "./open-ssh.mjs";

const activity = (page, name) => page.locator(`.activity-button[aria-label^="${name}"]`);
const settings = (page) => page.getByRole("dialog", { name: "Settings" });
const dialog = (page) => page.locator("dialog[open]");
const exact = (panel, text) => panel.getByText(text, { exact: true }).first();
const button = (panel, text) => panel.locator("button", { hasText: text }).first();
const icon = (page, name) => page.getByRole("button", { name, exact: true }).first();
const menu = (page) => page.getByRole("menu");
const item = (page, name) => page.getByRole("menuitem", { name, exact: true });
const row = (page, name) => page.locator("#connections-panel [role=treeitem]", { hasText: new RegExp(`^${name}`) }).first();
const tab = (page) => page.locator("[role=tab][aria-selected=true]").first();
/** The tab in front, with its panes. */
const front = (page) => page.locator(".tab-panel:not([hidden])");
/** A field and its name over it. */
const field = (panel, name) => [exact(panel, name), panel.getByLabel(name, { exact: true }).first()];

// The parts of the window to look at: the categories and what is beside them, or only the latter.
const BOTH = [240, 130, 620, 380];
const PANEL = [424, 130, 576, 353];
/** The activity bar and the side panel. */
const SIDE = [0, 40, 440, 336];

/** A box to tick and what it says. */
const tick = (panel, name) => [panel.getByRole("checkbox", { name }).first(), exact(panel, name)];

/** The part of a dialog or a page around an option, from its left edge. */
async function around(panel, option, [width, height] = [620, 380]) {
  const box = await panel.boundingBox();
  const { y, height: high } = await option.boundingBox();
  return [box.x, Math.max(box.y, Math.min(y + high / 2 - height / 2, box.y + box.height - height)), width, height];
}

/** Brings an option into sight with the wheel, as a person does. */
async function reach({ page, over }, panel, option) {
  await over(panel, { dy: 0.6 });
  const { y, height } = await panel.boundingBox();
  for (let turns = 0; turns < 60; turns++) {
    const box = await option.boundingBox();
    if (box && box.y > y + 60 && box.y + box.height < y + height * 0.72) break;
    await page.mouse.wheel(0, 60);
    await sleep(40);
  }
  await sleep(250);
}

/**
 * Settings, one of its categories, and there what `find` gives: the option most people look for.
 * With `far`, the width and height to look at, it is not among the first ones.
 */
const setting = (category, find, { check, far, ...options } = {}) => ({
  act: async (clip) => {
    const { page, step, show } = clip;
    await step(activity(page, "Settings"));
    await step(settings(page).getByRole("tab", { name: category, exact: true }), { dx: 0.7 });
    const panel = settings(page).getByRole("tabpanel");
    await check?.(panel);
    const option = find(panel);
    if (far) await reach(clip, panel, [option].flat().at(-1));
    const area = far ? await around(settings(page), [option].flat()[0], far) : BOTH;
    await show(option, { area, phone: far ? undefined : PANEL, tight: true, ...options });
  },
});

/** The keys of an SSH agent of this computer would be in the recording, below the part in sight. */
const noAgent = async (panel) => {
  const agent = panel.locator(".key-item", { hasText: "OpenSSH agent" });
  await agent.waitFor();
  if (!/Not running/.test(await agent.innerText())) throw new Error("an SSH agent is running: stop it first, or its keys would be recorded");
};

/** Opens folders of the tree. */
const unfold = (...folders) => async ({ page }) => {
  for (const name of folders) {
    if (await row(page, name).getAttribute("aria-expanded") !== "true") await row(page, name).click();
  }
  await sleep(250);
};

/** Every terminal in sight waits at its prompt. */
const prompt = (page) => until(page, () => {
  const terminals = [...document.querySelectorAll(".tab-panel:not([hidden]) .xterm-rows")];
  return terminals.length > 0 && terminals.every((rows) =>
    /[$#] *$/.test([...rows.children].map((line) => line.textContent.trimEnd()).filter(Boolean).at(-1) ?? ""));
});

/** A session of a server, in a tab. */
const connected = (name = "web-01") => async ({ page }) => {
  await unfold("web")({ page });
  await row(page, name).dblclick();
  await prompt(page);
  await sleep(300);
};

/** What `names` say in the menu that the right button opens on `from`: one item, or the first and the last. */
const inMenu = (from, ...names) => async ({ page, step, show }) => {
  await step(from(page), { button: "right", dx: 0.35 });
  const options = names.length ? names.map((name) => item(page, name)) : [page.getByRole("menuitem").first(), page.getByRole("menuitem").last()];
  await show(options, { area: menu(page), dx: 0.92 });
};
const server = (page) => row(page, "web-01");
const folder = (page) => row(page, "web");
/** The size to look at of what is far down in Settings. */
const NEAR = [620, 380];
const terminal = (page) => front(page).locator(".xterm-screen").first();

/** The menu beside "New connection…". */
const ways = (page) => icon(page, "More ways to add a connection");

/** A server's editor, one of its sections, and there what `find` gives. */
const editor = (section, find, options) => ({
  before: unfold("web"),
  act: async (clip) => {
    const { page, step, show } = clip;
    await step(server(page), { button: "right", dx: 0.35 });
    await step(item(page, "Edit…"));
    await step(dialog(page).getByRole("tab", { name: section, exact: true }));
    const option = find(dialog(page).locator("[role=tabpanel]:visible"));
    await show(option, { area: await around(dialog(page), [option].flat()[0]), ...options });
  },
});

/** A command of the palette, by what is typed to find it. */
const command = async ({ page, step, type }, text) => {
  await step(page.locator(".title-bar-search"), { dx: 0.3 });
  await dialog(page).locator("input").waitFor();
  await type(text, 70);
  await sleep(250);
  return dialog(page).getByRole("option").first();
};

/** The folder of the run, where the made-up files are. */
const files = (env) => dirname(env.SPELAION_USER_DIR);

/** A server's files in a tab of their own, with those of this computer beside them if `local`. */
const explorer = ({ local } = {}) => async ({ page }) => {
  // The demo's servers keep what another clip has uploaded.
  execFileSync("docker", ["exec", "spelaion-demo-web-02", "rm", "-f", "/srv/shop/release-notes.md"]);
  await unfold("web")({ page });
  await row(page, "web-02").click({ button: "right" });
  await item(page, "Open files").click();
  const panel = front(page);
  await panel.locator(".files-row", { hasText: "notes.md" }).waitFor();
  const go = async (list, path, file) => {
    await list.locator(".files-path").first().fill(path);
    await page.keyboard.press("Enter");
    await panel.locator(".files-row", { hasText: file }).first().waitFor();
  };
  await go(panel, "/srv/shop", "deploy.sh");
  if (!local) return;
  await panel.locator('[data-bar-control="local-toggle"]').click();
  // It opens the person's own folder, which must not be recorded.
  await go(panel.locator(".files-local"), join(files(run.env), "shop"), "release-notes.md");
  if (await panel.locator(".files-local .files-row").count() !== 3) throw new Error("this computer's side shows another folder");
  await sleep(300);
};
const local = (page, name) => front(page).locator(".files-local .files-row", { hasText: name });

/** The MCP agents page, one of its sections. */
const agents = async ({ page, step }, section) => {
  await step(activity(page, "MCP agents"));
  await step(page.locator("#agents-panel .page-sections [role=radio]", { hasText: section }));
};
const access = (page, id) => page.locator(`#agents-panel [data-server="${id}"]`);
/** What an agent may do on a server, in Security. */
const permission = (first, last = first) => async (clip) => {
  const { page, show } = clip;
  await agents(clip, "Security");
  const line = access(page, "build");
  const names = [first, last].map((name) => line.locator(".agents-capabilities").first().locator(".check-field", { hasText: name }));
  await reach(clip, page.locator("#agents-panel"), names[1]);
  const { x, y } = await line.boundingBox();
  await show(names, { area: [x, y - 170, 620, 380], phone: [x + 190, y - 90, 380, 316], tight: true, dx: 1.06, dy: 0.6 });
};
/** An AI agent's calls: what the page's Activity shows. It ends with `close`. */
const claude = () => agent(run.env);

/** What the file of the team's server "reports" says, as another person of the team leaves it. */
const report = (host) => writeFileSync(join(files(run.env), "ops-team/.spelaion/servers/reports.toml"), `schema_version = 1\n\n${teamServer("reports", host)}`);
/** The team's folder, open and trusted unless `untrusted`. */
const team = ({ untrusted } = {}) => async ({ page }) => {
  report("reports.ops.example");
  await icon(page, "Open team folder…").click();
  await dialog(page).getByLabel("Folder").fill(join(files(run.env), "ops-team"));
  await button(dialog(page), "Open folder").click();
  await row(page, "ops-team").waitFor();
  await sleep(400);
  const trust = page.locator(".team-banner button", { hasText: "Trust" });
  if (!untrusted && await trust.isVisible()) await trust.click();
  if (!untrusted) await trust.waitFor({ state: "detached" });
  await sleep(300);
};

/** What a clip left open: the app keeps the sessions of a page that is loaded again. */
async function tidy(page) {
  await page.evaluate(() => [...document.querySelectorAll(".approval-card button")].find((b) => b.textContent.trim() === "Refuse")?.click());
  const open = page.locator("dialog[open], [role=menu]");
  for (let left = 6; left && await open.count(); left--) { await page.keyboard.press("Escape"); await sleep(200); }
  const close = page.locator(".tab-close");
  for (let left = 12; left && await close.count(); left--) {
    await close.first().evaluate((element) => element.click());
    await sleep(200);
    const sure = dialog(page).locator("button", { hasText: /^Close/ }).last();
    if (await sure.isVisible()) await sure.click();
    await sleep(200);
  }
  await page.evaluate(() => document.querySelectorAll('[aria-label^="Stop the forward of"]').forEach((b) => b.click()));
}

let run;
await clips("ssh", {
  open: async () => {
    run = await open(more);
    const { page } = run;
    const reload = page.reload.bind(page);
    page.reload = async () => { await tidy(page); return reload(); };
    return run;
  },
  ready: async (page) => {
    await page.locator("#connections-panel [role=treeitem]").first().waitFor();
    // What another clip left on.
    for (const [name, there] of [["Unpin", page.locator(".at-hand [id$=pinned] ~ .tree-row, .at-hand [role=group]:has-text('Pinned') .tree-row")], ["Close folder", row(page, "ops-team")]]) {
      if (!await there.first().isVisible()) continue;
      await there.first().click({ button: "right" });
      await item(page, name).click();
      await there.first().waitFor({ state: "detached" });
    }
    await sleep(300);
  },
  // By page of the guide.
  list: {
    "connections-activity-bar": {
      before: connected(),
      act: async ({ page, step, show }) => {
        await step(activity(page, "Transfers"));
        await step(activity(page, "Connections"));
        await show([activity(page, "Connections"), activity(page, "Kubernetes")], { area: SIDE, dx: 0.9 });
      },
    },
    "connections-menu": { before: unfold("web"), act: inMenu(server) },
    "connections-new": {
      act: async ({ page, step, show }) => {
        await step(ways(page));
        await show([page.getByRole("menuitem").first(), page.getByRole("menuitem").last()], { area: menu(page), dx: 0.92 });
      },
    },
    "connections-filter": {
      before: unfold("databases", "web"),
      act: async ({ page, step, type, show }) => {
        const filter = page.getByLabel("Filter the connections").locator("..");
        await step(filter, { dx: 0.4 });
        await type("env:prod", 90);
        await row(page, "web").waitFor({ state: "detached" });
        await show(filter, { area: SIDE, dx: 0.7 });
      },
    },
    "connections-open-all": { before: unfold("web"), act: inMenu(folder, "Open all as tabs (4)", "Open all as a grid, typing into all (4)") },
    "connections-defaults": { before: unfold("web"), act: inMenu(folder, "Edit defaults…") },
    "connections-folders": { before: unfold("web"), act: inMenu(folder, "New folder…", "Delete…") },
    "connections-editor": {
      act: async ({ page, step, show }) => {
        await step(icon(page, "New connection…"));
        const sections = dialog(page).getByRole("tab");
        await show([sections.first(), sections.last()], { area: await around(dialog(page), sections.first()), dx: 0.12, dy: 0.9 });
      },
    },
    "connections-login-commands": editor("Session", (panel) => field(panel, "Login commands"), { dx: 0.4 }),
    "connections-pin": {
      before: unfold("web"),
      act: async ({ page, step, show }) => {
        await step(server(page), { button: "right", dx: 0.35 });
        await step(item(page, "Pin"));
        const pinned = page.locator(".at-hand [role=group]", { hasText: "Pinned" });
        await show(pinned, { area: SIDE, dx: 0.5 });
      },
    },
    "connections-quick": {
      act: async ({ page, step, press, type, show }) => {
        await step(ways(page));
        await step(item(page, "Quick connect"));
        await show(page.locator(".quick-connect-field"), { area: SIDE, dx: 0.8, dy: 0.5 });
        await press();
        await type("deploy@web-01", 70);
      },
    },
    "connections-import-openssh": {
      act: async ({ page, step, show }) => {
        await step(ways(page));
        await step(item(page, "Import from OpenSSH…"));
        await show([exact(dialog(page), "OpenSSH configuration"), dialog(page).locator("input"), button(dialog(page), "Read")], { area: dialog(page), dx: 0.985, dy: 0.95 });
      },
    },
    "connections-import-others": {
      act: async ({ page, step, show }) => {
        await step(ways(page));
        await show([item(page, "Import from PuTTY…"), item(page, "Import from WinSSHTerm…")], { area: menu(page), dx: 0.94 });
      },
    },

    "routes-profiles": {
      act: async ({ page, step, show }) => {
        await step(icon(page, "Network profiles…"));
        await show(button(dialog(page), "New profile…"), { area: dialog(page) });
      },
    },
    "routes-knocking": editor("Route", (panel) => [exact(panel, "Port knocking"), button(panel, "Add knock")], { dx: 0.98, dy: 0.95 }),
    "routes-test": {
      before: unfold("web"),
      act: async ({ page, step, show }) => {
        await step(server(page), { button: "right", dx: 0.35 });
        await step(item(page, "Edit…"));
        await step(button(dialog(page), "Test connection"));
        const result = dialog(page).getByText("Every part of the route was reached.");
        await result.waitFor();
        await sleep(200);
        await show([result, ...["Hop 1", "Hop 2", "Server web-01"].map((hop) => dialog(page).locator("li", { hasText: hop }))], { area: await around(dialog(page), result), tight: true, dx: 1.05 });
      },
    },
    "routes-login": editor("Authentication", (panel) => field(panel, "Authentication"), { dx: 0.4 }),
    "routes-passphrase": {
      before: unfold("databases"),
      act: async ({ page, step, show }) => {
        await step(row(page, "db-replica"), { twice: true, dx: 0.35 });
        await dialog(page).getByText("Unlock private key").first().waitFor();
        await sleep(300);
        await show([exact(dialog(page), "Passphrase"), dialog(page).locator("label", { hasText: "Remember it in the system keychain" }), dialog(page).locator("label", { hasText: "Keep this key unlocked" })], { area: dialog(page), dx: 0.9 });
      },
    },
    "routes-keys": setting("Keys and agents", (panel) => [button(panel, "Load a key…"), button(panel, "Generate a key…")], { check: noAgent, far: [760, 466] }),
    "routes-host-key": {
      act: async ({ page, step, show }) => {
        await step(row(page, "build"), { twice: true, dx: 0.35 });
        await dialog(page).getByText("Trust this server's key?").first().waitFor();
        await sleep(300);
        await show([dialog(page).getByText("SHA256:").last(), button(dialog(page), "Trust and connect")], { area: dialog(page), dx: 0.94, dy: 0.94 });
      },
    },
    "routes-legacy": editor("Route", (panel) => field(panel, "Legacy algorithms"), { dx: 0.4 }),
    "routes-padlock": {
      before: connected(),
      act: async ({ page, show }) => {
        await show(front(page).locator(".session-exchange"), { area: [780, 480, 460, 280] });
      },
    },
    "routes-log": {
      before: connected(),
      act: async ({ page, step, show }) => {
        await step(tab(page), { button: "right", dx: 0.35 });
        await step(item(page, "Connection log"));
        await show(front(page).locator(".log-panel"), { area: [330, 480, 910, 280], dx: 0.4, dy: 0.1 });
      },
    },

    "workspace-welcome": {
      act: async ({ page, show }) => {
        const actions = page.locator(".welcome-actions button");
        await show([actions.first(), actions.last()], { area: [500, 260, 560, 344] });
      },
    },
    "workspace-tab-menu": { before: connected(), act: inMenu(tab) },
    "workspace-tell": {
      before: connected(),
      act: async ({ page, step, show }) => {
        await step(tab(page), { button: "right", dx: 0.35 });
        await step(item(page, "Tell me when it finishes"));
        await show(page.locator(".tab-watched"), { area: [330, 40, 440, 270] });
      },
    },
    "workspace-figures": { before: unfold("web"), act: inMenu(server, "Show CPU, memory and disk") },
    "workspace-panes": {
      before: connected(),
      act: async ({ page, step, show }) => {
        await step(tab(page), { button: "right", dx: 0.35 });
        await step(item(page, "Split to the right"));
        const second = front(page).locator(".pane").nth(1);
        await second.getByText("Connected", { exact: true }).waitFor();
        await prompt(page);
        await sleep(300);
        await show(second, { area: [330, 40, 910, 720], phone: [700, 40, 400, 333], dx: 0.6, dy: 0.4 });
      },
    },
    "workspace-input-group": {
      before: async ({ page }) => {
        await connected()({ page });
        await tab(page).click({ button: "right" });
        await item(page, "Split to the right").click();
        await front(page).locator(".pane").nth(1).getByText("Connected", { exact: true }).waitFor();
        await prompt(page);
      },
      act: async ({ page, step, show }) => {
        await step(tab(page), { button: "right", dx: 0.35 });
        await step(item(page, "New input group with this tab"));
        const group = front(page).locator(".pane").first();
        await show([group.locator(".group-mark"), group.locator(".group-leave")], { area: [330, 40, 620, 380], phone: [330, 40, 400, 316] });
      },
    },
    "workspace-command-bar": {
      before: connected(),
      act: async (clip) => {
        const { page, step, show } = clip;
        await step(await command(clip, "command bar"), { dx: 0.6 });
        await show(page.locator(".command-bar"), { area: [330, 420, 910, 340], dx: 0.3, dy: 0.8 });
      },
    },
    "workspace-windows": { before: connected(), act: inMenu(tab, "Move to new window") },
    "workspace-restore": setting("Tabs and windows", (panel) => tick(panel, "Connect the tabs restored at start"), { far: NEAR }),
    "workspace-palette": {
      before: connected(),
      act: async (clip) => {
        const { page, show } = clip;
        await command(clip, "split");
        await show(page.getByRole("listbox", { name: "Commands" }), { area: dialog(page), dx: 0.7 });
      },
    },
    "workspace-search": { before: connected(), act: inMenu(terminal, "Search…") },
    "workspace-copy": { before: connected(), act: inMenu(terminal, "Copy", "Select all") },
    "workspace-session-log": setting("Connections", (panel) => tick(panel, "Log every session"), { far: NEAR }),
    "workspace-forwarding": editor("Session", (panel) => [...field(panel, "Agent forwarding"), ...field(panel, "X11 forwarding")], { dx: 0.5 }),
    "workspace-local-shell": {
      act: async (clip) => {
        const { page, show } = clip;
        await show(await command(clip, "local shell"), { area: dialog(page), dx: 0.5 });
      },
    },
    "workspace-runner": {
      before: unfold("web"),
      act: async ({ page, step, press, type, show }) => {
        await step(folder(page), { button: "right", dx: 0.35 });
        await step(item(page, "Run a command on its servers…"));
        const line = field(dialog(page), "Command");
        await show(line, { area: await around(dialog(page), line[1]), dx: 0.4 });
        await press();
        await type("uptime", 80);
      },
    },

    "files-show": {
      before: connected(),
      act: async ({ page, step, show }) => {
        await step(tab(page), { button: "right", dx: 0.35 });
        await step(item(page, "Show files"));
        const panel = front(page).locator(".files").first();
        await panel.locator(".files-row", { hasText: "notes.md" }).waitFor();
        await sleep(200);
        await show(panel, { area: [620, 40, 620, 380], dx: 0.5, dy: 0.45 });
      },
    },
    "files-menu": {
      before: explorer(),
      act: async ({ page, step, show }) => {
        await step(front(page).locator(".files-row", { hasText: "docker-compose.yml" }), { button: "right", dx: 0.12 });
        await show([page.getByRole("menuitem").first(), page.getByRole("menuitem").last()], { area: menu(page), dx: 0.92 });
      },
    },
    "files-upload": {
      before: explorer(),
      act: async ({ page, step, show }) => {
        await step(front(page).locator(".files-row", { hasText: "shared" }), { button: "right", dx: 0.12 });
        await show([item(page, "Upload files…"), item(page, "Upload a folder…")], { area: menu(page), dx: 0.92 });
      },
    },
    "files-follow": {
      before: async ({ page }) => {
        await connected()({ page });
        await tab(page).click({ button: "right" });
        await item(page, "Show files").click();
        await front(page).locator(".files-row", { hasText: "notes.md" }).waitFor();
      },
      act: async ({ page, press, show }) => {
        await show(front(page).locator("label.files-follow"), { area: [620, 40, 620, 380], dx: 0.96, dy: 0.8 });
        await press();
      },
    },
    "files-local": {
      before: explorer(),
      act: async ({ page, show }) => {
        await show(front(page).locator('[data-bar-control="local-toggle"]'), { area: [620, 40, 620, 380] });
      },
    },
    "files-compare": {
      before: explorer({ local: true }),
      act: async ({ page, step, show }) => {
        await step(front(page).locator('[data-bar-control="compare"]'));
        const choices = dialog(page).locator(".compare-choice");
        await choices.last().waitFor();
        await sleep(300);
        await show(choices, { area: await around(dialog(page), choices, [760, 440]) });
      },
    },
    "files-transfers": {
      before: async (clip) => {
        await explorer({ local: true })(clip);
        const { page } = clip;
        await local(page, "release-notes.md").click({ button: "right" });
        await page.getByRole("menuitem", { name: /^Upload to/ }).click();
        await front(page).locator(".files-remote .files-row", { hasText: "release-notes.md" }).waitFor();
        await sleep(500);
      },
      act: async ({ page, step, show }) => {
        await step(activity(page, "Transfers"));
        await show(page.locator(".transfer").first(), { area: SIDE, dx: 0.7, dy: 0.9 });
      },
    },
    "files-exists": {
      before: explorer({ local: true }),
      act: async ({ page, step, show }) => {
        await step(local(page, "README.md"), { button: "right", dx: 0.25 });
        await step(page.getByRole("menuitem", { name: /^Upload to/ }));
        const choices = dialog(page).locator("button:not(.dialog-close)");
        await choices.first().waitFor();
        await sleep(300);
        await show([choices.first(), choices.last()], { area: dialog(page) });
      },
    },
    "files-edit": {
      before: explorer(),
      act: async ({ page, step, show }) => {
        await step(front(page).locator(".files-row", { hasText: "docker-compose.yml" }), { button: "right", dx: 0.12 });
        await show(item(page, "Edit"), { area: menu(page) });
      },
    },
    "files-protocol": editor("Files", (panel) => field(panel, "Protocol for files"), { dx: 0.4 }),

    "containers-panel": {
      before: connected(),
      act: async ({ page, step, show }) => {
        await step(tab(page), { button: "right", dx: 0.35 });
        await step(item(page, "Containers"));
        const panel = front(page).locator(".containers-panel");
        await panel.locator(".containers-row").first().waitFor();
        await sleep(200);
        await show([panel.locator(".containers-row").first(), panel.locator(".containers-row").last()], { area: [620, 80, 620, 420], phone: [900, 80, 340, 340], dx: 0.6 });
      },
    },
    "containers-local": {
      act: async ({ page, show }) => {
        await show(activity(page, "This machine's containers"), { area: SIDE });
      },
    },
    "containers-kubernetes": {
      before: connected(),
      act: async ({ page, step, show }) => {
        await step(tab(page), { button: "right", dx: 0.35 });
        await step(item(page, "Kubernetes"));
        const line = (level, name) => front(page).locator(`.pods-panel [role=treeitem][aria-level="${level}"]`, { hasText: name }).first();
        for (const [level, name] of [[1, "shop-staging"], [2, "shop"]]) {
          await line(level, name).waitFor();
          await step(line(level, name).locator(".pods-chevron"));
        }
        await line(3, "shop-web").waitFor();
        await sleep(200);
        // By its place: the player measures these rows before it has painted them.
        const [first, last] = await Promise.all([line(3, "shop-api"), line(3, "shop-web")].map((pod) => pod.boundingBox()));
        await show([first.x, first.y, first.width, last.y + last.height - first.y].map(Math.round), { area: [620, 80, 620, 420], phone: [900, 80, 340, 340], dx: 0.62, dy: 0.99 });
      },
    },
    "containers-clusters": {
      act: async ({ page, show }) => {
        await show(activity(page, "Kubernetes"), { area: SIDE });
      },
    },
    "containers-new-cluster": {
      act: async ({ page, step, show }) => {
        await step(ways(page));
        await show(item(page, "New cluster…"), { area: menu(page) });
      },
    },
    "containers-files": {
      before: async (clip) => {
        await connected()(clip);
        await tab(clip.page).click({ button: "right" });
        await item(clip.page, "Containers").click();
        await front(clip.page).locator(".containers-row").first().waitFor();
      },
      act: async ({ page, step, show }) => {
        const panel = front(page).locator(".containers-panel");
        await step(panel.locator(".containers-row", { hasText: "shop-web" }), { dx: 0.5 });
        await show(button(panel.locator(".containers-actions"), "Files"), { area: [620, 380, 620, 380], phone: [900, 440, 340, 320] });
      },
    },

    "forwards-add": editor("Forwards", (panel) => button(panel, "Add a forward")),
    "forwards-start": {
      before: unfold("web"),
      act: async ({ page, step, show }) => {
        await step(server(page), { button: "right", dx: 0.35 });
        await step(item(page, "Start forwards"));
        await step(activity(page, "Forwards"));
        await page.getByText(/^Listening on/).first().waitFor();
        await show(page.locator("#forwards-panel .transfer").first(), { area: SIDE, dx: 0.7, dy: 0.9 });
      },
    },

    "tools-server": editor("Tools", (panel) => button(panel, "Add tool")),
    "tools-open-in": { act: inMenu((page) => row(page, "office-pc"), "Open in Remote Desktop") },

    "teams-open": {
      act: async ({ page, step, press, type, show }) => {
        await step(icon(page, "Open team folder…"));
        const folder = dialog(page).getByLabel("Folder");
        await show([exact(dialog(page), "Folder"), folder], { area: dialog(page), dx: 0.7 });
        await press();
        await type("C:\\work\\ops-team", 50);
      },
    },
    // The first of a trusted folder: closing it keeps the trust.
    "teams-trust": {
      before: team({ untrusted: true }),
      act: async ({ page, show }) => {
        const trust = page.locator(".team-banner button");
        await show(trust, { area: [48, 420, 440, 340] });
      },
    },
    "teams-review": {
      before: async (clip) => {
        await team()(clip);
        report("reports-2.ops.example");
        await clip.page.locator(".team-banner button", { hasText: "Review changes…" }).waitFor({ timeout: 30_000 });
        await sleep(300);
      },
      act: async ({ page, step, show }) => {
        await step(page.locator(".team-banner button"));
        const change = dialog(page).locator(".review-item").first();
        await change.waitFor();
        await sleep(200);
        await show(button(change, "Accept"), { area: await around(dialog(page), change, [740, 400]), phone: undefined });
      },
    },
    "teams-snippets": {
      before: team(),
      ...setting("Snippets", (panel) => panel.getByText("Disk space").first(), { far: NEAR }),
    },
    "teams-save-in": {
      before: team(),
      act: async ({ page, step, show }) => {
        await step(icon(page, "New connection…"));
        const place = field(dialog(page), "Save in");
        await show(place, { area: await around(dialog(page), place[0]), dx: 0.4 });
      },
    },
    "teams-values": {
      before: team(),
      act: async ({ page, step, show }) => {
        await step(row(page, "gateway"), { twice: true, dx: 0.35 });
        const value = dialog(page).locator("input").first();
        await value.waitFor();
        await sleep(300);
        await show([exact(dialog(page), "name"), value], { area: dialog(page) });
      },
    },

    "agents-access": { act: permission("Run commands", "Interactive shells") },
    "agents-left": {
      act: async (clip) => {
        const { page, show } = clip;
        await agents(clip, "Security");
        const left = page.getByRole("table", { name: "Access with no server" });
        const remove = button(left, "Remove");
        await reach(clip, page.locator("#agents-panel"), remove);
        const { y } = await remove.boundingBox();
        await show(remove, { area: [80, y - 200, 1160, 400] });
      },
    },
    "agents-shells": { act: permission("Interactive shells") },
    "agents-read-only": {
      act: async (clip) => {
        const { page, show } = clip;
        await agents(clip, "Security");
        const option = page.locator("#agents-panel .agents-read-only");
        await show([option.locator("input"), option.getByText("Every agent is read-only", { exact: true })], { area: [48, 200, 620, 380], tight: true });
      },
    },
    "agents-approve": { act: permission("Approve each in the app") },
    "agents-card": {
      before: connected(),
      act: async ({ page, show }) => {
        const client = await claude();
        const answer = client.call("run_command", { connection: "web/web-01", command: "sudo nginx -s reload" });
        const card = page.locator(".approval-card");
        await card.waitFor();
        await sleep(400);
        await show([button(card, "Refuse"), card.locator("button", { hasText: "Approve" }).first()], { area: card, dx: 0.94 });
        // Once the clip is saved, the agent gives its call up.
        setTimeout(() => { answer.catch(() => {}); client.close(); }, 4000);
      },
    },
    "agents-propose": {
      act: async (clip) => {
        const { page, show } = clip;
        await agents(clip, "Security");
        const option = page.locator("#agents-panel .agents-propose");
        await show([option.locator("input"), option.getByText("Agents may propose new connections", { exact: true })], { area: [48, 380, 620, 380], tight: true });
      },
    },
    "agents-activity": {
      before: async ({ page }) => {
        const client = await claude();
        await client.call("list_connections", {});
        await client.call("read_file", { connection: "web/web-02", path: "/srv/shop/docker-compose.yml" });
        await client.call("run_command", { connection: "web/web-02", command: "uptime" });
        await client.call("run_command", { connection: "databases/db-main", command: "df -h" });
        client.close();
        await page.reload();
        await row(page, "web").waitFor();
      },
      act: async (clip) => {
        const { page, show } = clip;
        await agents(clip, "Activity");
        const calls = page.locator("#agents-panel .mcp-call");
        await calls.first().waitFor();
        // What was asked and its outcome, of every call.
        await show([calls.first().locator("td").nth(5), calls.last().locator("td").nth(6)], { area: [470, 240, 740, 440], dx: 0.6, dy: 0.97 });
      },
    },
    "agents-review": {
      before: async ({ page }) => {
        await activity(page, "MCP agents").click();
        await page.locator("#agents-panel .page-sections [role=radio]", { hasText: "Security" }).click();
        await page.locator("#agents-panel .agents-propose input").click();
        await until(page, () => document.querySelector("#agents-panel .agents-propose input").checked);
        const client = await claude();
        const server = (name, host, env, folder) => ({ name, host, user: "deploy", env, folder });
        await client.call("propose_connections", { connections: [server("app-01", "10.20.0.11", "dev", "app"), server("app-02", "10.20.0.12", "test", "app"), server("cache-01", "10.20.0.21", "prod", "cache")] });
        client.close();
        await activity(page, "Connections").click();
        await activity(page, "MCP agents (").waitFor();
        await sleep(300);
      },
      act: async ({ page, step, show }) => {
        await step(activity(page, "MCP agents"));
        await step(button(page.locator("#agents-panel .agents-proposal").first(), "Review"));
        const add = button(dialog(page), "Add the ticked");
        await add.waitFor();
        await sleep(300);
        await show(add, { area: dialog(page) });
      },
    },
    "agents-clients": {
      act: async (clip) => {
        const { page, show } = clip;
        await agents(clip, "Configuration");
        const install = page.locator("#agents-panel button", { hasText: "Install configuration" });
        await show(install.first(), { area: [80, 220, 620, 380] });
      },
    },

    "settings-open": {
      act: async ({ page, step, show }) => {
        await step(activity(page, "Settings"));
        const categories = settings(page).getByRole("tab");
        await show([categories.first(), categories.last()], { area: [240, 80, 760, 520], phone: [240, 130, 400, 316] });
      },
    },
    "settings-appearance": setting("Appearance", (panel) => [exact(panel, "Theme"), panel.getByRole("radiogroup").first()]),
    "settings-terminal": setting("Terminal", (panel) => [exact(panel, "Color scheme"), panel.getByLabel("Color scheme")]),
    "settings-scrolling": setting("Scrolling", (panel) => [exact(panel, "When output arrives while you have scrolled up"), panel.getByRole("combobox")]),
    "settings-mouse": setting("Mouse", (panel) => [exact(panel, "Right button"), panel.getByLabel("Right button")]),
    "settings-tabs": setting("Tabs and windows", (panel) => [panel.getByRole("checkbox").first(), panel.locator("label").first()]),
    "settings-connections": setting("Connections", (panel) => [button(panel, "Export connections…"), button(panel, "Import connections…")]),
    "settings-files": setting("Files", (panel) => [exact(panel, "Editor"), panel.getByLabel("Editor")]),
    "settings-tools": setting("Tools", (panel) => button(panel, "Add a tool")),
    "settings-snippets": setting("Snippets", (panel) => button(panel, "Add a snippet"), { area: PANEL }),
    "settings-keys": setting("Keys and agents", (panel) => button(panel, "Lock keys"), { check: noAgent }),
    "settings-variables": setting("Variables and secrets", (panel) => panel.locator(".form"), { area: PANEL, dx: 0.6 }),
    "settings-known-hosts": setting("Known hosts", (panel) => panel.locator(".host-row").first(), { area: PANEL, dy: 0.5 }),
    "settings-color-schemes": setting("Color schemes", (panel) => button(panel, "Duplicate"), { area: PANEL }),
    "settings-highlighting": setting("Highlighting", (panel) => button(panel, "Add rule"), { area: [240, 155, 620, 380] }),
    "settings-shortcuts": setting("Shortcuts", (panel) => button(panel, /^Change/), { area: PANEL }),
    "settings-updates": setting("Updates", (panel) => button(panel, "Check now")),
    "settings-agents": {
      act: async ({ page, step, show }) => {
        await step(activity(page, "MCP agents"));
        await show(page.locator("#agents-panel .page-sections"), { area: [40, 50, 600, 368], tight: true });
      },
    },
  },
});
