import { execSync } from "node:child_process";

/** Every run starts from the same freshly seeded test database. */
export default function setup() {
  const url = "postgresql://eduvance:eduvance@localhost:54329/eduvance_test";
  const env = { ...process.env, DATABASE_URL: url, DIRECT_URL: url };
  execSync("npx prisma migrate deploy", { env, stdio: "pipe" });
  execSync("npx tsx prisma/seed.ts", { env, stdio: "pipe" });
}
