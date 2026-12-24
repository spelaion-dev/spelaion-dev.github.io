// The clips of SpelaionSSH's docs: `node clips-ssh.mjs` records them all, and `node clips-ssh.mjs
// settings-updates` only that one. `--dry` rehearses them with pictures.
// .github/docs-site/clips-ssh.json says where each one goes.
import { clips } from "./clips.mjs";
import { sleep } from "./lib.mjs";
import { open } from "./open-ssh.mjs";

const activity = (page, name) => page.locator(`.activity-button[aria-label="${name}"]`);
const settings = (page) => page.getByRole("dialog", { name: "Settings" });
const exact = (panel, text) => panel.getByText(text, { exact: true }).first();
const button = (panel, text) => panel.locator("button", { hasText: text }).first();

// The parts of the window to look at: the categories and what is beside them, or only the latter.
const BOTH = [240, 130, 620, 380];
const PANEL = [424, 130, 576, 353];

/** Settings, one of its categories, and there what `find` gives: the option most people look for. */
const setting = (category, find, { check, ...options } = {}) => ({
  act: async ({ page, step, show }) => {
    await step(activity(page, "Settings"));
    await step(settings(page).getByRole("tab", { name: category, exact: true }), { dx: 0.7 });
    await check?.(settings(page).getByRole("tabpanel"));
    await show(find(settings(page).getByRole("tabpanel")), { area: BOTH, phone: PANEL, tight: true, ...options });
  },
});

/** The keys of an SSH agent of this computer would be in the recording, below the part in sight. */
const noAgent = async (panel) => {
  const agent = panel.locator(".key-item", { hasText: "OpenSSH agent" });
  await agent.waitFor();
  if (!/Not running/.test(await agent.innerText())) throw new Error("an SSH agent is running: stop it first, or its keys would be recorded");
};

await clips("ssh", {
  open,
  ready: async (page) => {
    await page.getByRole("treeitem").first().waitFor();
    await sleep(300);
  },
  // By page of the guide.
  list: {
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
