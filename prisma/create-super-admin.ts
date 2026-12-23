/**
 * Creates the first super administrator on a database without demo data:
 *   npm run admin:create -- you@school.org "Your Name"
 * It prints a random password once. Change it under Settings after signing in.
 */
import { randomBytes } from "node:crypto";
import { existsSync } from "node:fs";
if (existsSync(".env") && !process.env.DATABASE_URL) process.loadEnvFile(".env");

import bcrypt from "bcryptjs";
import { saveRoles } from "./roles";

async function main() {
  const email = (process.argv[2] ?? "").trim().toLowerCase();
  const name = (process.argv[3] ?? "").trim();
  if (!/^\S+@\S+\.\S+$/.test(email) || !name) throw new Error('Use: npm run admin:create -- you@school.org "Your Name"');
  const { db } = await import("../src/server/db");
  try {
    if (await db.user.findUnique({ where: { email } })) throw new Error("An account with that email already exists. Nothing was changed.");
    await saveRoles(db);
    const password = `${randomBytes(12).toString("base64url")}7`;
    await db.user.create({ data: { email, name, roleKey: "SUPER_ADMIN", passwordHash: await bcrypt.hash(password, 12) } });
    console.log(`Created ${email}. One-time password: ${password}`);
  } finally {
    await db.$disconnect();
  }
}

main().catch((error) => { console.error(error instanceof Error ? error.message : error); process.exit(1); });
