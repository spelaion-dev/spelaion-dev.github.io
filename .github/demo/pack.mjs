// Turns a recording into what the page loads: `node pack.mjs db` (or ssh) writes demo/db.js.
// Give another folder after the name to look at the result first.
import { readFileSync, writeFileSync } from "node:fs";
import { hostname, userInfo } from "node:os";
import { join, resolve } from "node:path";
import { here, takes } from "./lib.mjs";

const [name, folder = join(here, "../../demo")] = process.argv.slice(2);
if (!["db", "ssh"].includes(name)) throw new Error("node pack.mjs db | ssh [folder]");
const { events, files } = JSON.parse(readFileSync(join(takes, `${name}.json`), "utf8"));

/** The folder the app had open, wherever it was on this computer. Some come with their \ doubled. */
const place = (text) => text.replace(/(?:\\+\?\\+)?[A-Z]:[\\/]+[^"'<>|:*?\n]*?spelaion-demo-\w+[\\/]+(\w+)/gi, "C:\\work\\$1");

// The terminal writes its colors into the page instead of taking them from the theme: here each
// one gets its light pair. They are those of SpelaionSSH's two themes, dark first.
const COLORS = [
  ["223, 226, 231", "31, 35, 40"], ["17, 19, 23", "251, 251, 252"],
  ["255, 185, 56", "242, 157, 29"], ["44, 60, 93", "203, 216, 243"],
];
const colors = (text) => COLORS.reduce((t, [dark, light]) => t
  .replaceAll(`rgb(${dark})`, `light-dark(rgb(${light}), rgb(${dark}))`)
  .replaceAll(`rgba(${dark}, 0.5)`, `light-dark(rgba(${light}, 0.5), rgba(${dark}, 0.5))`), text);

const change = (text) => {
  for (const [url, data] of Object.entries(files)) text = text.replaceAll(url, data);
  if (text.includes("spelaion-demo-")) text = place(text);
  return name === "ssh" && text.includes("rgb") ? colors(text) : text;
};
const walk = (value) => {
  if (typeof value === "string") return change(value);
  if (Array.isArray(value)) return value.map(walk);
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, walk(v)]));
  return value;
};
const first = events[0].timestamp;
const out = walk(events).map((event) => ({ ...event, timestamp: event.timestamp - first + 1 }));

// Nothing of this computer goes online. The hosts' own /home/deploy is part of the demo.
const text = JSON.stringify(out);
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const secret = new RegExp(`.{0,40}(${escape(userInfo().username)}|${escape(hostname())}|AppData|spelaion-demo-|[\\\\/]Users[\\\\/]|/home/(?!deploy)|tauri\\.localhost/assets).{0,40}`, "gi");
const left = [...new Set(text.match(secret) ?? [])];
if (left.length) {
  console.error("Something of this computer is left:", left.slice(0, 5));
  process.exit(1);
}

const file = resolve(folder, `${name}.js`);
writeFileSync(file, `(window.demos??={}).${name}=${text.replace(/<\/script/gi, "<\\/script")};`);
console.log(`${file}: ${text.length} bytes, ${out.length} events, ${(out.at(-1).timestamp / 1000).toFixed(1)} s`);
