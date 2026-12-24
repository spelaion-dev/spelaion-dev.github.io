// What both recordings share: starting an app nobody sees, recording its page and moving like a
// person does.
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

export const here = import.meta.dirname;
export const takes = join(here, "takes");
export const WIDTH = 1240;
export const HEIGHT = 760;
/** With --dry nothing is recorded: each step leaves a picture in takes/, to see where it fails. */
export const DRY = process.argv.includes("--dry");
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** The installed app's program: `variable` says where it is when it is not where Windows' installer leaves it. */
export function program(variable, installed) {
  return process.env[variable] ?? join(process.env.LOCALAPPDATA ?? "", installed);
}

const freePort = () => new Promise((done) => {
  const server = createServer().listen(0, "127.0.0.1", () => {
    const { port } = server.address();
    server.close(() => done(port));
  });
});

/** A folder for one run, outside the repository: `remove` deletes it. */
export function temporary() {
  const dir = mkdtempSync(join(tmpdir(), "spelaion-demo-"));
  const remove = async () => {
    // The web view's own processes end a little after the app and hold its files until then.
    for (let left = 40; left > 0; left--) {
      try { return rmSync(dir, { recursive: true, force: true }); } catch { await sleep(250); }
    }
    console.warn(`Something still uses ${dir}: delete it by hand.`);
  };
  return { dir, remove };
}

/**
 * Starts an app with its window off the screen (it never takes the focus) and with nothing of the
 * person's: `personal` is its folder of settings, `state` the web view's. Gives its page.
 */
export async function start(exe, args, { personal, state, env = {} }) {
  const port = await freePort();
  const flags = [
    `--remote-debugging-port=${port}`,
    // An unseen window keeps drawing.
    "--disable-features=CalculateNativeWinOcclusion", "--disable-backgrounding-occluded-windows",
    "--disable-renderer-backgrounding", "--disable-background-timer-throttling",
  ];
  const full = {
    ...process.env, ...env,
    SPELAION_USER_DIR: personal,
    SPELAION_MCP_CLIENTS_HOME: join(state, "ai"),
    SPELAION_NO_UPDATES: "1",
    SPELAION_E2E_OFFSCREEN: "1",
    WEBVIEW2_USER_DATA_FOLDER: join(state, "webview2"),
    WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS: flags.join(" "),
  };
  const app = spawn(exe, args, { env: full, stdio: "ignore", windowsHide: true });
  const failed = new Promise((_, no) => {
    app.on("error", no);
    app.on("exit", (code) => no(new Error(`${exe} ended (${code})`)));
  });
  failed.catch(() => {});
  const ended = new Promise((done) => app.on("exit", done));
  const [browser, page] = await Promise.race([attach(port), failed]).catch((error) => { app.kill(); throw error; });
  page.setDefaultTimeout(12_000);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await cdp.send("Emulation.setDeviceMetricsOverride", { width: WIDTH, height: HEIGHT, deviceScaleFactor: 1, mobile: false });
  const close = async () => {
    await browser.close().catch(() => {});
    app.kill();
    await ended;
  };
  return { page, port, env: full, close };
}

async function attach(port) {
  for (const until = Date.now() + 30_000; Date.now() < until; await sleep(250)) {
    const browser = await chromium.connectOverCDP(`http://127.0.0.1:${port}`).catch(() => null);
    for (let i = 0; browser && i < 80; i++) {
      const page = browser.contexts()[0]?.pages()[0];
      if (page) return [browser, page];
      await sleep(100);
    }
  }
  throw new Error("the app opened no page to drive");
}

/** Records the page until `save`. The marks are what assets/home.js reads. */
export async function recorder(page, name) {
  const begun = Date.now();
  const log = (what) => console.log(((Date.now() - begun) / 1000).toFixed(1).padStart(5), what);
  mkdirSync(takes, { recursive: true });
  let pictures = 0;
  const shot = async () => {
    if (DRY) await page.screenshot({ path: join(takes, `${name}-${String(++pictures).padStart(2, "0")}.png`) });
  };
  const custom = (tag, value) => DRY || page.evaluate(([t, v]) => window.__record.addCustomEvent(t, v), [tag, value]);
  if (!DRY) {
    const source = readFileSync(join(here, "node_modules/@rrweb/record/dist/record.umd.min.cjs"), "utf8");
    await page.evaluate(`(() => {
      const module = { exports: {} }, exports = module.exports;
      ${source}
      window.__record = module.exports.record ?? window.rrwebRecord?.record ?? module.exports;
      window.__events = [];
      window.__stop = window.__record({
        emit: (event) => window.__events.push(event),
        // Of this computer, not of the demo: what a field suggests (its programs and fonts), and the
        // servers in the person's own ~/.ssh/known_hosts.
        blockSelector: 'datalist, .host-group[aria-label$="known_hosts"]',
        sampling: { mousemove: 40, scroll: 80 }, slimDOMOptions: "all", inlineImages: true,
      });
    })()`);
  }
  return {
    log, shot,
    /** A chapter starts here. */
    chapter: async (title) => { log(title); await custom("chapter", title); },
    /** What a phone shows from here on: the window's part from (x, y), `width` wide. */
    look: (x, y, width = 500) => custom("look", [x, y, width]),
    /** A mark of another kind: the clips of the docs have their own. */
    mark: custom,
    /** The still picture of the chapter, for who asks for less motion. */
    still: async () => { await custom("still", 1); await shot(); },
    save: async () => {
      if (DRY) return;
      const events = await page.evaluate(() => { window.__stop(); return JSON.stringify(window.__events); });
      writeFileSync(join(takes, `${name}.json`), JSON.stringify({ events: JSON.parse(events), files: await assets(page, events) }));
      log(`takes/${name}.json, ${events.length} bytes`);
    },
  };
}

/** The app's own pictures and fonts that the recording names, as data: addresses. */
async function assets(page, events) {
  const urls = [...new Set(events.match(/https?:\/\/(?:tauri\.localhost|localhost:\d+)\/assets\/[\w.-]+/g) ?? [])];
  return Object.fromEntries(await Promise.all(urls.map(async (url) => [url, await page.evaluate(async (address) => {
    const blob = await (await fetch(address)).blob();
    // The app answers with its page for a file it does not have.
    if (blob.type.startsWith("text/html")) throw new Error(`the app has no ${address}`);
    return new Promise((done) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result);
      reader.readAsDataURL(blob);
    });
  }, url)])));
}

/** A person's hand: the pointer glides to an element, then presses. */
export function hand(page) {
  let at = [600, 420];
  const to = async (x, y, ms = 420) => {
    const steps = Math.max(6, Math.round(ms / 24));
    const [fromX, fromY] = at;
    for (let i = 1; i <= steps; i++) {
      const k = i / steps;
      const eased = k * k * (3 - 2 * k);
      await page.mouse.move(fromX + (x - fromX) * eased, fromY + (y - fromY) * eased);
      await sleep(20);
    }
    at = [x, y];
  };
  const over = async (locator, { ms, dx = 0.5, dy = 0.5 } = {}) => {
    const box = await locator.boundingBox();
    await to(box.x + box.width * dx, box.y + box.height * dy, ms);
  };
  const press = async (clickCount = 1) => {
    await page.mouse.down({ clickCount });
    await sleep(60);
    await page.mouse.up({ clickCount });
  };
  const click = async (locator, options = {}) => {
    await over(locator, options);
    await sleep(130);
    await press();
    if (options.twice) { await sleep(60); await press(2); }
  };
  /** Types at `ms` a key, a little uneven. */
  const type = async (text, ms = 42) => {
    for (const key of text) {
      await page.keyboard.type(key);
      await sleep(key === " " ? ms * 0.6 : ms + Math.random() * 26);
    }
  };
  return { to, over, press, click, type };
}

/** Waits until `test` holds in the page. Playwright's waitForFunction needs eval, which the apps forbid. */
export async function until(page, test, argument) {
  for (const end = Date.now() + 12_000; !(await page.evaluate(test, argument)); await sleep(50)) {
    if (Date.now() > end) throw new Error(`it never held: ${test}`);
  }
}

/** Runs a recording and leaves nothing behind; a failure leaves a picture in takes/. */
export async function take(name, open, act) {
  const run = await open();
  try {
    await act(run);
  } catch (error) {
    await run.page.screenshot({ path: join(takes, `${name}-failed.png`) }).catch(() => {});
    throw error;
  } finally {
    await run.close();
  }
}
