// Starts the database (when local) and the app together. Pass --prod to serve the production build.
// Only this computer can reach it. Set HOST=0.0.0.0 to open the demo on a phone in the same network.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { loadEnv, root, startLocalDb, usesLocalDb } from "./lib/local-db.mjs";

if (!existsSync(path.join(root, ".env"))) {
  console.error("No .env found. Run `npm run setup` first.");
  process.exit(1);
}
loadEnv();
const stop = usesLocalDb() ? await startLocalDb() : async () => {};
const next = path.join(root, "node_modules/next/dist/bin/next");
const mode = process.argv.includes("--prod") ? "start" : "dev";
const port = process.env.PORT ?? "3000";
const app = spawn(process.execPath, [next, mode, "-p", port, "-H", process.env.HOST ?? "localhost"], { cwd: root, stdio: "inherit" });
let stopping = false;
const shutdown = async (code = 0) => {
  if (stopping) return;
  stopping = true;
  app.kill();
  await stop();
  process.exit(code);
};
app.once("exit", (code) => shutdown(code ?? 0));
process.once("SIGINT", () => shutdown());
process.once("SIGTERM", () => shutdown());
