// What the clips of SpelaionDB's docs need besides the demo's shop: another client's connections to
// import, connections of the person's own, a key with a passphrase, and an AI agent.
import { execFileSync, spawn } from "node:child_process";
import { createCipheriv } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { createInterface } from "node:readline";
import { program } from "./lib.mjs";

const write = (file, text) => {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
};

/** A DBeaver with three connections, and none of the other clients this computer may have. */
export function clients(dir) {
  const none = join(dir, "none");
  const files = join(dir, "dbeaver/General/.dbeaver");
  const postgres = (name, configuration) => ({ provider: "postgresql", driver: "postgres-jdbc", name, configuration: { port: "5432", ...configuration } });
  write(join(files, "data-sources.json"), JSON.stringify({
    folders: {},
    connections: {
      "postgres-jdbc-1": postgres("Payments", { host: "payments.internal", database: "payments", type: "prod" }),
      "postgres-jdbc-2": postgres("Reports", { host: "reports.internal", database: "reports", type: "dev" }),
      "mysql8-3": { provider: "mysql", driver: "mysql8", name: "Blog", configuration: { host: "blog.internal", port: "3306", database: "blog", type: "dev" } },
    },
  }));
  // Its saved passwords, made up too, as DBeaver writes them: with a key that is the same for everyone.
  const saved = Object.fromEntries(["postgres-jdbc-1", "postgres-jdbc-2", "mysql8-3"].map((id) => [id, { "#connection": { user: "shop", password: "made-up" } }]));
  const iv = Buffer.alloc(16, 7);
  const cipher = createCipheriv("aes-128-cbc", Buffer.from("babb4a9f774ab853c96c2d653dfe544a", "hex"), iv);
  write(join(files, "credentials-config.json"), Buffer.concat([iv, cipher.update(JSON.stringify(saved)), cipher.final()]));
  return {
    SPELAION_DBEAVER_DIR: join(dir, "dbeaver"),
    ...Object.fromEntries(["JETBRAINS", "TABLEPLUS", "WORKBENCH", "PGADMIN", "BEEKEEPER"].map((client) => [`SPELAION_${client}_DIR`, none])),
    SPELAION_HEIDISQL_REGISTRY: "off",
  };
}

/** An AI agent, as its program starts one: `spelaiondb mcp`, over standard input and output. */
export async function agent(env) {
  const child = spawn(program("SPELAIONDB_CLI", "SpelaionDB/spelaiondb.exe"), ["mcp"], { env, stdio: ["pipe", "pipe", "ignore"], windowsHide: true });
  const ended = new Promise((done) => child.on("exit", done));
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
    // It ends by itself once nobody writes to it, and its engine with it. Cut off, the engine stays.
    close: async () => {
      child.stdin.end();
      const late = setTimeout(() => child.kill(), 5000);
      await ended;
      clearTimeout(late);
    },
  };
}

/** A connection of the person's own to the demo's PostgreSQL, with what `more` adds to its file. */
export const connection = (name, more = "") => `schema_version = 1
name = "${name}"
engine = "postgres"
host = "127.0.0.1"
port = 25432
user = "shop"
database = "shop"
${more}
[tls]
mode = "disable"
`;

/** An SSH key with a passphrase, made for this only: no server knows it. */
export function lockedKey(dir) {
  const file = join(dir, "keys/id_work");
  mkdirSync(dirname(file), { recursive: true });
  if (!existsSync(file)) execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "made-up", "-C", "demo", "-f", file]);
  return file;
}

/** Leaves in the run's folder the files a clip needs. What it gives back puts everything as it was. */
export function place(dir, files) {
  const before = Object.keys(files).map((name) => join(dir, name)).map((file) => [file, existsSync(file) ? readFileSync(file) : null]);
  for (const [name, text] of Object.entries(files)) {
    if (text === null) rmSync(join(dir, name), { force: true });
    else write(join(dir, name), text);
  }
  return () => before.forEach(([file, text]) => (text === null ? rmSync(file, { force: true }) : write(file, text)));
}

/** Another program's session in the demo's PostgreSQL, for the monitor to show. `end` stops them all. */
const psql = (name, sql) => spawn("docker", ["exec", "--env", `PGAPPNAME=${name}`, "spelaion-demo-postgres", "psql", "-U", "shop", "-c", sql], { stdio: "ignore", windowsHide: true });
export const sessions = {
  /** One holds an order for a minute and another waits for it. Neither changes anything. */
  start() {
    psql("backoffice", "begin; select * from orders where id = 1042 for update; select pg_sleep(60); rollback");
    setTimeout(() => psql("webshop", "begin; update orders set status = status where id = 1042; rollback"), 700);
  },
  end: () => new Promise((done) => {
    psql("end", "select pg_terminate_backend(pid) from pg_stat_activity where application_name in ('backoffice', 'webshop')").on("exit", done);
  }),
};
