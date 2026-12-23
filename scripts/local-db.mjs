import { loadEnv, startLocalDb } from "./lib/local-db.mjs";

loadEnv();
const stop = await startLocalDb();
console.log("PostgreSQL is ready on localhost:54329 (databases: eduvance, eduvance_test). Ctrl+C stops it.");
const keepAlive = setInterval(() => {}, 1 << 30);
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, async () => { clearInterval(keepAlive); await stop(); process.exit(0); });
}
