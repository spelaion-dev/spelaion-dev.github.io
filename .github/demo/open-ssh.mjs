// Opens SpelaionSSH for a recording: a made-up person's connections, in English and dark.
import { spawn } from "node:child_process";
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { here, program, start, temporary } from "./lib.mjs";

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

/**
 * Opens the app. The clips of the docs show more than the home page: `more` adds to that person's
 * folders, before the app starts, what they need.
 */
export async function open(more) {
  const { dir, remove } = temporary();
  const personal = join(dir, "personal");
  const key = join(dir, "id_ed25519");
  copyFileSync(join(here, "keys/id_demo"), key);
  copyFileSync(join(here, "keys/id_demo.pub"), `${key}.pub`);
  fill(personal, key);
  await more?.({ dir, personal, key });
  // The containers and the clusters of this computer are not the demo's: the app asks where nobody answers.
  const env = { KUBECONFIG: join(dir, "kubeconfig"), DOCKER_HOST: "tcp://127.0.0.1:1" };
  const app = await start(exe, [], { personal, state: dir, env }).catch(async (error) => { await remove(); throw error; });
  return { ...app, close: async () => { await app.close(); await remove(); } };
}

/** An AI agent, as its program starts one: `<app> mcp`, over standard input and output. */
export async function agent(env) {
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
