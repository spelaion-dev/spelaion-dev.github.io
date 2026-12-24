// The pictures the page shows until the player is there: the first frame of each recording in both
// themes. `node stills.mjs [folder]`, the folder with db.js and ssh.js (demo/).
import { writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright-core";
import { HEIGHT, here, sleep, WIDTH } from "./lib.mjs";

const demo = join(here, "../../demo");
const folder = resolve(process.argv[2] ?? demo);
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  await Promise.all(["db", "ssh"].map(async (name) => {
    const page = await browser.newPage({ viewport: { width: WIDTH, height: HEIGHT } });
    await page.setContent(`<!doctype html><style>body{margin:0}.replayer-wrapper{position:absolute;left:0;top:0}
      iframe{border:0;display:block}.replayer-mouse{display:none}</style>`);
    await page.addScriptTag({ path: join(demo, "replay.js") });
    await page.addScriptTag({ path: join(folder, `${name}.js`) });
    await page.evaluate((app) => {
      window.player = new window.rrwebReplay.Replayer(window.demos[app], {
        root: document.body, mouseTail: false, triggerFocus: false, showWarning: false,
        insertStyleRules: ["html[data-theme=light]{color-scheme:light}", "html[data-theme=dark]{color-scheme:dark}"],
      });
    }, name);
    const cdp = await page.context().newCDPSession(page);
    for (const theme of ["dark", "light"]) {
      await page.evaluate((t) => {
        window.player.pause(60);
        window.player.iframe.contentDocument.documentElement.dataset.theme = t;
      }, theme);
      await sleep(500);
      const { data } = await cdp.send("Page.captureScreenshot", { format: "webp", quality: 80 });
      writeFileSync(join(folder, `${name}-${theme}.webp`), Buffer.from(data, "base64"));
    }
  }));
} finally {
  await browser.close();
}
