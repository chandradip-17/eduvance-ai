import { afterAll, vi } from "vitest";
import { session } from "./session";

// Only the framework edges are replaced. Permissions, validation, scoping and SQL are the real thing.
vi.mock("@/server/auth", () => ({
  auth: async () => (session.userId ? { userId: session.userId } : null), signIn: vi.fn(), signOut: vi.fn(), clientIp: async () => "test",
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined, set: () => undefined }), headers: async () => new Headers() }));
vi.mock("next/server", async (original) => ({ ...(await original<typeof import("next/server")>()), after: (job: () => Promise<unknown>) => { session.jobs.push(Promise.resolve().then(job)); } }));

afterAll(async () => {
  await Promise.allSettled(session.jobs);
  const { db } = await import("@/server/db");
  await db.$disconnect();
});
