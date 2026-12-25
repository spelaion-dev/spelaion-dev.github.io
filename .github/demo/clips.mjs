// The short recordings of the docs: each one shows where an option is. clips-db.mjs and
// clips-ssh.mjs say what each clip does; this records them, packs them into clips/<app>/ and takes
// their still pictures.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { chromium } from "playwright-core";
import { clipFigure } from "../docs-site/lib.mjs";
import { clean, shorten, walk } from "./clean.mjs";
import { DRY, hand, here, recorder, sleep, take, takes } from "./lib.mjs";

const site = join(here, "../..");

/**
 * Records an app's clips, or only those named in the command. Each one starts from the window just
 * loaded and `ready` (which gets the clip), does its `before` without recording and then its `act`.
 * One that fails keeps its published version, and all of them are named at the end. With --stills it
 * only takes the still pictures again, of the recordings there are.
 */
export async function clips(app, { open, ready, list }) {
  const asked = process.argv.slice(2).filter((arg) => !arg.startsWith("--"));
  const unknown = asked.filter((name) => !list[name]);
  if (unknown.length) throw new Error(`no clip is called ${unknown.join(", ")}. There are: ${Object.keys(list).join(", ")}`);
  const names = asked.length ? asked : Object.keys(list);
  if (process.argv.includes("--stills")) return stills(app, names);
  const failed = [];
  const done = [];
  let used = false;
  await take(`${app}-clips`, open, async ({ page }) => {
    for (const name of names) {
      try {
        if (used) await page.reload();
        used = true;
        await ready(page, list[name]);
        await record(page, `${app}-${name}`, list[name]);
        if (!DRY) pack(app, name);
        done.push(name);
      } catch (error) {
        await page.screenshot({ path: join(takes, `${app}-${name}-failed.png`) }).catch(() => {});
        failed.push(name);
        console.error(`The clip "${name}" stopped: ${error.message}\n  takes/${app}-${name}-failed.png shows where.`);
      }
    }
  });
  if (done.length && !DRY) {
    if (!asked.length) prune(app, Object.keys(list));
    share(app);
    await stills(app, done);
  }
  if (failed.length) {
    console.error(`\nNot recorded: ${failed.join(", ")}. The others are done.`);
    process.exitCode = 1;
  }
}

/** One clip: the whole window for a moment, what `act` does, and its last moment for another. */
async function record(page, name, { before, act }) {
  const mouse = hand(page);
  await page.evaluate(`(${shortenPaths})(${shorten})`);
  await before?.({ page, sleep, ...mouse });
  await mouse.to(640, 470, 1);
  await sleep(200);
  const { shot, mark, save } = await recorder(page, name);
  const point = (value) => mark("mark", value);

  /**
   * Where an option is: a locator, several (all of them together) or `[x, y, width, height]`. The
   * recording names its elements too, as another computer's fonts may leave them somewhere else.
   * `tight` is around what they hold, for a line that goes on empty to the end of its box.
   */
  const place = async (what, tight) => {
    if (typeof what[0] === "number") return { rect: what };
    const boxes = [];
    const ids = [];
    for (const one of [what].flat()) {
      await one.waitFor();
      boxes.push(tight ? await one.evaluate(textBox) : await one.boundingBox());
      ids.push(await one.evaluate((element) => window.__record?.mirror.getId(element)));
    }
    const left = Math.min(...boxes.map((b) => b.x));
    const top = Math.min(...boxes.map((b) => b.y));
    const right = Math.max(...boxes.map((b) => b.x + b.width));
    const bottom = Math.max(...boxes.map((b) => b.y + b.height));
    return { ids, ...(tight && { tight }), rect: [left, top, right - left, bottom - top].map(Math.round) };
  };
  // The pointer stays to one side, so that it does not cover what it points at.
  const aside = { ms: 520, dx: 0.78, dy: 0.72 };
  /** The pointer goes to an option on the way, which is marked, and presses it. */
  const step = async (option, { button = "left", twice = false, ...where } = {}) => {
    const value = await place(option);
    await mouse.over(option, { ...aside, ...where });
    await point(value);
    await sleep(320);
    await shot();
    await page.mouse.down({ button });
    await sleep(60);
    await page.mouse.up({ button });
    if (twice) await mouse.press(2);
    await sleep(120);
    await point(null);
  };
  /**
   * The option the clip is about: marked until the end, while the view comes closer to `area`, the
   * part of the window that has to be read. A phone has room for less: `phone` is where it looks.
   */
  const show = async (option, { area = option, phone, tight = false, dx = aside.dx, dy = aside.dy } = {}) => {
    const value = { ...await place(option, tight), area: (await place(area)).rect, ...(phone && { phone: (await place(phone)).rect }) };
    const [left, top, width, height] = value.rect;
    await mouse.to(left + width * dx, top + height * dy, aside.ms);
    await point(value);
    await sleep(1000);
    await shot();
  };
  await point(null);
  await sleep(500);
  await act({ page, step, show, sleep, ...mouse });
  await sleep(700);
  await mark("end", 1);
  await sleep(60);
  await save();
}

/** The box of what an element holds, or of a control. assets/clips.js measures it the same way. */
function textBox(element) {
  const range = document.createRange();
  if (element.matches("button, input, select, textarea")) range.selectNode(element);
  else range.selectNodeContents(element);
  const { x, y, width, height } = range.getBoundingClientRect();
  return { x, y, width, height };
}

/**
 * In the page: paths of this computer look as they will in the recording (clean.mjs), so that the
 * text takes the same place.
 */
function shortenPaths(shorten) {
  const fix = (node) => {
    const text = shorten(node.data);
    if (text !== node.data) node.data = text;
  };
  const every = (from) => {
    const texts = document.createTreeWalker(from, NodeFilter.SHOW_TEXT);
    while (texts.nextNode()) fix(texts.currentNode);
  };
  every(document.body);
  new MutationObserver((changes) => changes.forEach(({ target, addedNodes }) => {
    if (target.nodeType === Node.TEXT_NODE) fix(target);
    addedNodes.forEach((node) => (node.nodeType === Node.TEXT_NODE ? fix(node) : every(node)));
  })).observe(document.body, { subtree: true, childList: true, characterData: true });
}

const folder = (app) => join(site, "clips", app);
const read = (file) => JSON.parse(readFileSync(file, "utf8"));

/**
 * Writes clips/<app>/<name>.json. The long texts of a recording (styles, fonts, icons) are the same
 * in all of the app's: they go to shared.json, by a code that takes their place here.
 */
function pack(app, name) {
  mkdirSync(folder(app), { recursive: true });
  const file = join(folder(app), "shared.json");
  const shared = existsSync(file) ? read(file) : {};
  const events = walk(clean(read(join(takes, `${app}-${name}.json`)), app), (text) => {
    if (text.length < 1000) return text;
    const code = `shared:${createHash("sha256").update(text).digest("hex").slice(0, 12)}`;
    shared[code] = text;
    return code;
  });
  writeFileSync(file, JSON.stringify(shared));
  writeFileSync(join(folder(app), `${name}.json`), JSON.stringify(events));
  console.log(`clips/${app}/${name}.json: ${(events.at(-1).timestamp / 1000).toFixed(1)} s`);
}

/** Takes away what belongs to no clip of the list any more. */
function prune(app, names) {
  for (const file of readdirSync(folder(app))) {
    if (file !== "shared.json" && !names.includes(file.replace(/((-(dark|light))(-phone)?)?\.\w+$/, ""))) rmSync(join(folder(app), file));
  }
}

/** Leaves in shared.json only what some clip uses. */
function share(app) {
  const used = readdirSync(folder(app)).filter((file) => file.endsWith(".json") && file !== "shared.json")
    .map((file) => readFileSync(join(folder(app), file), "utf8")).join("");
  const file = join(folder(app), "shared.json");
  writeFileSync(file, JSON.stringify(Object.fromEntries(Object.entries(read(file)).filter(([code]) => used.includes(code)))));
}

const TYPES = { ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp" };

/** The last moment of each clip, as the page's own player shows it: per theme, wide and on a phone. */
async function stills(app, names) {
  // With the scroll bars, as a reader's browser shows them.
  const browser = await chromium.launch({ channel: "msedge", headless: true, ignoreDefaultArgs: ["--hide-scrollbars"] });
  try {
    for (const [phone, width, height, scale] of [["", 720, 441, 2], ["-phone", 360, 300, 3]]) {
      const page = await browser.newPage({ viewport: { width: width + 40, height: 900 }, deviceScaleFactor: scale, reducedMotion: "reduce" });
      await page.route("http://site.test/**", (route) => {
        const path = decodeURIComponent(new URL(route.request().url()).pathname);
        if (path === "/") return route.fulfill({ contentType: "text/html", body: `<!doctype html><html data-theme="dark"><link rel="stylesheet" href="/assets/clips.css"><style>body{margin:20px}.clip{margin:0;width:${width}px}.clip-view{height:${height}px;aspect-ratio:auto!important;border:0!important;border-radius:0!important}</style>${names.map((name) => clipFigure(`${app}/${name}`, "")).join("")}<script src="/assets/clips.js"></script>` });
        const file = join(site, path);
        return existsSync(file) ? route.fulfill({ path: file, contentType: TYPES[extname(file)] }) : route.fulfill({ status: 404 });
      });
      await page.goto("http://site.test/");
      for (const name of names) {
        const figure = page.locator(`[data-clip="${app}/${name}"]`);
        await figure.evaluate((element) => element.last());
        for (const theme of ["dark", "light"]) {
          await page.evaluate((value) => { document.documentElement.dataset.theme = value; }, theme);
          await sleep(400);
          const png = await figure.locator(".clip-view").screenshot();
          writeFileSync(join(folder(app), `${name}-${theme}${phone}.webp`), await webp(page, png));
        }
        await figure.evaluate((element) => element.remove());
      }
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

/** Playwright takes no WebP pictures: the browser itself turns the PNG into one. */
async function webp(page, png) {
  const data = await page.evaluate(async (source) => {
    const image = await createImageBitmap(await (await fetch(source)).blob());
    const canvas = new OffscreenCanvas(image.width, image.height);
    canvas.getContext("2d").drawImage(image, 0, 0);
    const blob = await canvas.convertToBlob({ type: "image/webp", quality: 0.8 });
    return new Promise((done) => {
      const reader = new FileReader();
      reader.onload = () => done(reader.result.split(",")[1]);
      reader.readAsDataURL(blob);
    });
  }, `data:image/png;base64,${png.toString("base64")}`);
  return Buffer.from(data, "base64");
}
