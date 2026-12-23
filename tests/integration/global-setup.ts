import { execSync } from "node:child_process";
import net from "node:net";

const url = "postgresql://eduvance:eduvance@localhost:54329/eduvance_test";

export default async function setup() {
  const open = await new Promise<boolean>((resolve) => {
    const s = net.connect({ port: 54329, host: "127.0.0.1" });
    s.once("connect", () => { s.destroy(); resolve(true); });
    s.once("error", () => resolve(false));
  });
  if (!open) throw new Error("The local database is not running. Start it with `npm run db:start` in another terminal.");
  const env = { ...process.env, DATABASE_URL: url, DIRECT_URL: url };
  execSync("npx prisma migrate deploy", { env, stdio: "pipe" });
  execSync("npx tsx prisma/seed.ts", { env, stdio: "pipe" });
}
