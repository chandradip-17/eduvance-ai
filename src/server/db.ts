import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForDb = globalThis as unknown as { db?: PrismaClient };

export const db =
  globalForDb.db ??
  new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL, max: 10 }) });

if (process.env.NODE_ENV !== "production") globalForDb.db = db;

export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];
