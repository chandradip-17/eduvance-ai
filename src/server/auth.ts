import bcrypt from "bcryptjs";
import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import { headers } from "next/headers";
import { z } from "zod";
import { DEMO_ACCOUNTS, demoMode } from "@/lib/demo";
import { audit } from "./audit";
import { db } from "./db";
import { hitLimit } from "./rate-limit";

declare module "next-auth" {
  interface User { sessionVersion?: number }
  interface Session { userId?: string; sessionVersion?: number }
}

// Compared against when the account does not exist, so response time does not reveal which emails are registered.
const DUMMY_HASH = "$2b$11$45dHePyZBN22jzWwc1PPo.3DaA2DjX/e2qxRTtHlm1dn7xhnyuut2";
const SESSION_SECONDS = 8 * 60 * 60;

export async function clientIp(): Promise<string> {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "local";
}

async function startSession(user: { id: string; name: string; email: string; institutionId: string | null; sessionVersion: number }) {
  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  await audit({ id: user.id, institutionId: user.institutionId }, "auth.login", "User", user.id);
  return { id: user.id, name: user.name, email: user.email, sessionVersion: user.sessionVersion };
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  session: { strategy: "jwt", maxAge: SESSION_SECONDS },
  pages: { signIn: "/login" },
  providers: [
    Credentials({
      id: "password",
      credentials: { email: {}, password: {} },
      async authorize(raw) {
        const parsed = z.object({ email: z.email(), password: z.string().min(1).max(200) }).safeParse(raw);
        if (!parsed.success) return null;
        const email = parsed.data.email.toLowerCase();
        const ip = await clientIp();
        const blocked = (await hitLimit(`login:${email}`, 8, 900)) || (await hitLimit(`login-ip:${ip}`, 60, 900));
        if (blocked) return null;
        const user = await db.user.findUnique({ where: { email } });
        const valid = await bcrypt.compare(parsed.data.password, user?.passwordHash ?? DUMMY_HASH);
        if (!user || !valid || user.status !== "ACTIVE") return null;
        return startSession(user);
      },
    }),
    Credentials({
      id: "demo",
      credentials: { account: {} },
      async authorize(raw) {
        if (!demoMode()) return null;
        const account = DEMO_ACCOUNTS.find((a) => a.key === raw?.account);
        if (!account) return null;
        const user = await db.user.findUnique({ where: { email: account.email } });
        return user?.status === "ACTIVE" ? startSession(user) : null;
      },
    }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id as string;
        token.sv = user.sessionVersion;
      }
      return token;
    },
    session({ session, token }) {
      session.userId = token.sub ?? "";
      session.sessionVersion = token.sv as number | undefined;
      return session;
    },
  },
});
