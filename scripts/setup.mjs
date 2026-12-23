// One-time setup: .env, database, migrations, demo data. Safe to run again.
import { execSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, writeFileSync } from "node:fs";
import path from "node:path";
import { loadEnv, readEnvExample, root, startLocalDb, usesLocalDb } from "./lib/local-db.mjs";

const envFile = path.join(root, ".env");
if (!existsSync(envFile)) {
  const secret = randomBytes(32).toString("base64");
  writeFileSync(envFile, readEnvExample().replace('AUTH_SECRET=""', `AUTH_SECRET="${secret}"`));
  console.log("Created .env with a fresh AUTH_SECRET.");
}
loadEnv();
const run = (command) => execSync(command, { cwd: root, stdio: "inherit" });
const stop = usesLocalDb() ? await startLocalDb() : async () => {};
try {
  run("npx prisma generate");
  run("npx prisma migrate deploy");
  run("npx tsx prisma/seed.ts");
  console.log("\nSetup finished. Start the app with: npm run demo");
} finally {
  await stop();
}
