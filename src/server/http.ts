import { can, type Permission } from "@/lib/permissions";
import { hitLimit } from "./rate-limit";
import { getViewer, isMember, type Member } from "./viewer";

/** Rejects cross-site POSTs to route handlers. Server actions already get this check from Next.js. */
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return false;
  const host = request.headers.get("x-forwarded-host") ?? request.headers.get("host");
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

const problem = (status: number, error: string) => Response.json({ error }, { status, headers: { "Cache-Control": "no-store" } });

/** The same guard as server actions, for route handlers: signed in, a school member, permitted, rate limited. */
export async function apiMember(permission: Permission, perMinute = 60): Promise<{ viewer: Member; response?: never } | { viewer?: never; response: Response }> {
  const viewer = await getViewer();
  if (!viewer) return { response: problem(401, "Sign in first.") };
  if (!isMember(viewer) || !can(viewer.role, permission)) return { response: problem(403, "You do not have access to this.") };
  if (await hitLimit(`api:${viewer.id}:${permission}`, perMinute, 60)) return { response: problem(429, "Too many requests. Wait a minute.") };
  return { viewer };
}
export const missing = () => problem(404, "Not found.");
