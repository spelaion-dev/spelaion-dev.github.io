// Turns a recording into what the page loads: `node pack.mjs db` (or ssh) writes demo/db.js.
// Give another folder after the name to look at the result first.
import { readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { clean } from "./clean.mjs";
import { here, takes } from "./lib.mjs";

const [name, folder = join(here, "../../demo")] = process.argv.slice(2);
if (!["db", "ssh"].includes(name)) throw new Error("node pack.mjs db | ssh [folder]");
const out = clean(JSON.parse(readFileSync(join(takes, `${name}.json`), "utf8")), name);
const text = JSON.stringify(out);

const file = resolve(folder, `${name}.js`);
writeFileSync(file, `(window.demos??={}).${name}=${text.replace(/<\/script/gi, "<\\/script")};`);
console.log(`${file}: ${text.length} bytes, ${out.length} events, ${(out.at(-1).timestamp / 1000).toFixed(1)} s`);
