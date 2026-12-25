// Makes a recording fit to publish: the app's pictures and fonts go inside it, the terminal gets its
// light colors, and it stops if something of this computer is left.
import { hostname, userInfo } from "node:os";

/**
 * The run's own folder and the app's program, wherever they are on this computer: both in C:\work.
 * Some come with their \ doubled, or as in an address. clips.mjs also runs it inside the app's page.
 */
export const shorten = (text) => text
  .replace(/(?:\\+\?\\+)?[A-Z]:[\\/]+[^"'<>|:*?\n]*?spelaion-demo-\w+[\\/]+(\w+)/gi, "C:\\work\\$1")
  .replace(/[A-Z]%3A%5C[^"'<>\s]*?spelaion-demo-\w+/gi, "C%3A%5Cwork")
  .replace(/[A-Z]:[\\/]+Users[\\/]+[^\\/]+[\\/]+AppData[\\/]+Local[\\/]+(Spelaion(?:DB|SSH))/gi, "C:\\work\\$1");

// The terminal writes its colors into the page instead of taking them from the theme: here each
// one gets its light pair. They are those of SpelaionSSH's two themes, dark first.
const COLORS = [
  ["223, 226, 231", "31, 35, 40"], ["17, 19, 23", "251, 251, 252"],
  ["255, 185, 56", "242, 157, 29"], ["44, 60, 93", "203, 216, 243"],
];
const colors = (text) => COLORS.reduce((t, [dark, light]) => t
  .replaceAll(`rgb(${dark})`, `light-dark(rgb(${light}), rgb(${dark}))`)
  .replaceAll(`rgba(${dark}, 0.5)`, `light-dark(rgba(${light}, 0.5), rgba(${dark}, 0.5))`), text);

/** The events of a take of `app` (db or ssh), from 1 ms on. */
export function clean({ events, files }, app) {
  const change = (text) => {
    for (const [url, data] of Object.entries(files)) text = text.replaceAll(url, data);
    text = shorten(text);
    return app === "ssh" && text.includes("rgb") ? colors(text) : text;
  };
  const first = events[0].timestamp;
  const out = walk(events, change).map((event) => ({ ...event, timestamp: event.timestamp - first + 1 }));

  // Nothing of this computer goes online. The hosts' own /home/deploy is part of the demo, and so are
  // the AI clients' files in the run's folder.
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const secret = new RegExp(`.{0,40}(${escape(userInfo().username)}|${escape(hostname())}|(?<!C:\\\\+work\\\\+ai\\\\+)AppData|spelaion-demo-|[\\\\/]Users[\\\\/]|/home/(?!deploy)|tauri\\.localhost/assets).{0,40}`, "gi");
  const left = [...new Set(JSON.stringify(out).match(secret) ?? [])];
  if (left.length) throw new Error(`something of this computer is left: ${left.slice(0, 5).join(" ... ")}`);
  return out;
}

/** `value` with `change` done to every text in it. */
export function walk(value, change) {
  if (typeof value === "string") return change(value);
  if (Array.isArray(value)) return value.map((v) => walk(v, change));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v, change)]));
  return value;
}
