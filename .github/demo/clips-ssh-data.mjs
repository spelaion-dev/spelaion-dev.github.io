// What the clips of SpelaionSSH's docs need besides the demo's connections (open-ssh.mjs): a key
// with a passphrase, a server with tools, a team's folder, a folder of this computer to upload from
// and what agents could do on a server that is gone. All of it is made up.
import { execFileSync } from "node:child_process";
import { appendFileSync, copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const PASSPHRASE = "correct horse battery";

export function more({ dir, personal, key }) {
  const write = (file, text) => writeFileSync(file, `schema_version = 1\n\n${text}`);
  const servers = join(personal, "servers");

  // db-replica signs in with a key of its own, which has a passphrase.
  const locked = join(dir, "id_databases");
  copyFileSync(key, locked);
  execFileSync("ssh-keygen", ["-q", "-p", "-P", "", "-N", PASSPHRASE, "-f", locked]);
  write(join(servers, "databases/db-replica.toml"),
    `name = "db-replica"\nhost = "db-replica"\nuser = "deploy"\nauth = ["key"]\nidentity_file = '${locked}'\nenv = "prod"\ntunnel = "bastions"\n`);
  const known = join(personal, "known_hosts");
  const [, ...hostKey] = readFileSync(known, "utf8").split("\n")[0].split(" ");
  appendFileSync(known, `db-replica ${hostKey.join(" ")}\n`);

  // web-01 has a port to forward, and a Windows computer opens in Remote Desktop.
  appendFileSync(join(servers, "web/web-01.toml"), '\n[[forwards]]\ntype = "local"\nport = 28080\nto_host = "127.0.0.1"\nto_port = 80\n');
  write(join(servers, "office-pc.toml"), 'name = "office-pc"\nhost = "office-pc"\nuser = "ana"\nenv = "dev"\ntunnel = "bastions"\n\n[[tools]]\nname = "rdp"\n');

  // What agents may do on web-02, and what they could do on web-05, which is no longer there.
  appendFileSync(join(personal, "ssh/agents.toml"), '\n[[access]]\nserver = "web/web-02"\nrun_commands = true\nread_files = true\n\n[[access]]\nserver = "web/web-05"\nread_files = true\n');

  // A team's repository, which no clip but the teams' opens.
  const team = join(dir, "ops-team/.spelaion");
  for (const folder of ["servers", "snippets"]) mkdirSync(join(team, folder), { recursive: true });
  write(join(team, "servers/gateway.toml"), teamServer("gateway"));
  write(join(team, "servers/reports.toml"), teamServer("reports"));
  write(join(team, "snippets/disk.toml"), 'name = "Disk space"\nline = "df -h /"\n');

  // This computer's side of a copy: like the server's /srv/shop, with a file more.
  const shop = join(dir, "shop");
  mkdirSync(shop);
  for (const [file, size] of [["README.md", 1130], ["docker-compose.yml", 448], ["release-notes.md", 902]]) writeFileSync(join(shop, file), "#".repeat(size));
}

/** A server of the team's, as its file says it: each person signs in with their own user. */
export const teamServer = (name, host = `${name}.ops.example`) => `name = "${name}"\nhost = "${host}"\nuser = "\${user.name}"\nenv = "prod"\n`;
