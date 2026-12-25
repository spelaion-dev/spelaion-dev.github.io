// Opens SpelaionDB for a recording: the made-up shop's folder, trusted, in English and dark.
import { cpSync, mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { here, program, sleep, start, temporary } from "./lib.mjs";

/** `more` gets the run's folder before the app starts, to add to it, and gives its own variables. */
export async function open(more = () => ({})) {
  const { dir, remove } = temporary();
  const personal = join(dir, "personal");
  mkdirSync(personal);
  // The folder is opened from a copy, as the app may write in it.
  cpSync(join(here, "shop"), join(dir, "shop"), { recursive: true });
  const exe = program("SPELAIONDB_APP", "SpelaionDB/spelaion-desktop.exe");
  const env = { KUBECONFIG: join(dir, "none"), ...more(dir) };
  const app = await start(exe, [join(dir, "shop")], { personal, state: dir, env }).catch(async (error) => { await remove(); throw error; });
  return { ...app, close: async () => { await app.close(); await remove(); } };
}

/** Before the recording: English, dark, and the folder trusted. */
export async function settle(page) {
  const connections = page.locator(".connection-row");
  await connections.first().waitFor();
  const invoke = (command, args) => page.evaluate(([c, a]) => window.__TAURI_INTERNALS__.invoke(c, a), [command, args]);
  await invoke("set_language", { language: "en" });
  await invoke("set_theme", { theme: "dark" });
  await page.reload();
  await connections.first().waitFor();
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Review and trust" }).click();
  await dialog.getByRole("button", { name: "Trust", exact: true }).click();
  await dialog.waitFor({ state: "detached" });
  await sleep(500);
}

/** SpelaionDB paints its results on a canvas: from here on they are elements too. Again after a reload. */
export const copyGrid = (page) => page.evaluate(readFileSync(join(here, "grid.js"), "utf8"));
