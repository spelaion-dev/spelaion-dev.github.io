// The servers the apps connect to while they are recorded: `node servers.mjs up`, and `down` when
// you finish. They are containers of their own, with made-up data, that only this computer reaches.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { here, sleep } from "./lib.mjs";

const NAME = "spelaion-demo";
const docker = (...args) => execFileSync("docker", args, { encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] }).trim();
const run = (name, ...args) => docker("run", "--detach", "--label", NAME, "--name", `${NAME}-${name}`, "--network", NAME, "--network-alias", name, ...args);

function down() {
  const old = docker("ps", "--all", "--quiet", "--filter", `label=${NAME}`).split("\n").filter(Boolean);
  if (old.length) docker("rm", "--force", "--volumes", ...old);
  if (docker("network", "ls", "--quiet", "--filter", `name=^${NAME}$`)) docker("network", "rm", NAME);
}

async function up() {
  down();
  // The key the app signs in with and the one of every host: made here, for this only.
  const keys = join(here, "keys");
  mkdirSync(keys, { recursive: true });
  for (const key of ["id_demo", "hostkey"]) {
    if (!existsSync(join(keys, key))) execFileSync("ssh-keygen", ["-q", "-t", "ed25519", "-N", "", "-C", "demo", "-f", join(keys, key)]);
  }
  docker("build", "--quiet", "--tag", NAME, "--build-context", `keys=${keys}`, join(here, "hosts"));
  docker("network", "create", NAME);

  run("postgres", "--publish", "127.0.0.1:25432:5432", "--volume", `${join(here, "seed.sql")}:/docker-entrypoint-initdb.d/seed.sql:ro`,
    "--env", "POSTGRES_USER=shop", "--env", "POSTGRES_DB=shop", "--env", "POSTGRES_HOST_AUTH_METHOD=trust", "postgres:17");
  // The two hops are far enough for the connection's steps to be seen.
  const host = (name, ...args) => run(name, "--hostname", name, ...args, NAME);
  host("bastion", "--publish", "127.0.0.1:25222:22", "--cap-add", "NET_ADMIN", "--env", "DELAY=60ms");
  host("jump-eu", "--cap-add", "NET_ADMIN", "--env", "DELAY=60ms");
  for (const name of ["web-01", "web-02", "web-03", "web-04", "db-replica", "build"]) host(name);
  // One server is a release behind, which is what the demo finds out, and one runs nginx.
  docker("exec", `${NAME}-web-03`, "ln", "-sfn", "releases/2026-12-18", "/srv/shop/current");
  docker("exec", `${NAME}-web-01`, "nginx");

  // Ready is after the seed: while it runs, PostgreSQL only listens inside.
  for (let i = 0; ; i++) {
    try {
      execFileSync("docker", ["exec", `${NAME}-postgres`, "psql", "-h", "127.0.0.1", "-U", "shop", "-c", "select 1 from orders limit 1"], { stdio: "ignore" });
      break;
    } catch (error) {
      if (i > 60) throw error;
      await sleep(1000);
    }
  }
  console.log("Ready: PostgreSQL on 127.0.0.1:25432 and the SSH hosts behind 127.0.0.1:25222.");
}

if (process.argv[2] === "up") await up();
else if (process.argv[2] === "down") down();
else throw new Error("node servers.mjs up | down");
