// Real PostgreSQL 17 from npm binaries, for local development and demos only.
import { existsSync, readFileSync } from "node:fs";
import net from "node:net";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";

export const root = path.resolve(import.meta.dirname, "../..");
const dataDir = path.join(root, ".pgdata");
const LOCAL = { user: "eduvance", password: "eduvance", port: 54329, database: "eduvance" };

export function loadEnv() {
  const file = path.join(root, ".env");
  if (existsSync(file)) process.loadEnvFile(file);
}

export function usesLocalDb() {
  return (process.env.DATABASE_URL ?? "").includes(`localhost:${LOCAL.port}`);
}

export function portOpen(port) {
  return new Promise((resolve) => {
    const socket = net.connect({ port, host: "127.0.0.1" });
    socket.once("connect", () => { socket.destroy(); resolve(true); });
    socket.once("error", () => resolve(false));
  });
}

/** Starts the local database unless it is already running. Returns a stop function. */
export async function startLocalDb() {
  if (await portOpen(LOCAL.port)) return async () => {};
  const pg = new EmbeddedPostgres({
    databaseDir: dataDir,
    user: LOCAL.user,
    password: LOCAL.password,
    port: LOCAL.port,
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--locale=C"],
    onLog: () => {},
    onError: (message) => { if (String(message).includes("FATAL")) console.error(String(message)); },
  });
  const fresh = !existsSync(path.join(dataDir, "PG_VERSION"));
  if (fresh) await pg.initialise();
  await pg.start();
  const client = pg.getPgClient();
  await client.connect();
  for (const name of [LOCAL.database, `${LOCAL.database}_test`]) {
    const found = await client.query("select 1 from pg_database where datname = $1", [name]);
    if (found.rowCount === 0) await client.query(`create database ${name}`);
  }
  await client.end();
  return () => pg.stop();
}

export function readEnvExample() {
  return readFileSync(path.join(root, ".env.example"), "utf8");
}
