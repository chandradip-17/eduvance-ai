import { PrismaPg } from "@prisma/adapter-pg";
import { attachDatabasePool } from "@vercel/functions";
import { Pool } from "pg";
import { PrismaClient } from "@/generated/prisma/client";

const globalForDb = globalThis as unknown as { db?: PrismaClient };

/** The time limits turn a dead connection into an error the visitor can retry, instead of a page that never loads. */
function createPool() {
  const pool = new Pool({ connectionString: process.env.DATABASE_URL, max: 10, connectionTimeoutMillis: 10_000, query_timeout: 30_000, idleTimeoutMillis: 5_000, keepAlive: true });
  // An idle connection that drops is replaced on the next query. Without a listener it would end the process.
  pool.on("error", (error) => console.warn("An idle database connection closed:", error.message));
  // Vercel pauses idle servers. This closes unused connections first. Elsewhere it does nothing.
  attachDatabasePool(pool);
  return pool;
}

export const db =
  globalForDb.db ?? new PrismaClient({ adapter: new PrismaPg(createPool(), { disposeExternalPool: true }) });

if (process.env.NODE_ENV !== "production") globalForDb.db = db;

export type Tx = Parameters<Parameters<PrismaClient["$transaction"]>[0]>[0];
