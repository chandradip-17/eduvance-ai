import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/server/db";
import { apiMember, missing } from "@/server/http";
import { classSubjectScope, studentScope } from "@/server/scope";
import { readStoredFile } from "@/server/storage";

/** Every file belongs to one record, and whoever may open the record may open the file. */
export async function GET(_request: Request, { params }: RouteContext<"/api/files/[id]">) {
  const { viewer, response } = await apiMember("account.self", 120);
  if (response) return response;
  const learner = viewer.role === "STUDENT" || viewer.role === "GUARDIAN";
  const access: Prisma.FileAssetWhereInput[] = [
    { assignment: { classSubject: classSubjectScope(viewer), ...(learner ? { status: { not: "DRAFT" } } : {}) } },
    { submission: { student: studentScope(viewer), assignment: { classSubject: classSubjectScope(viewer) } } },
    { portfolioItem: { portfolio: { student: studentScope(viewer) } } },
  ];
  // Office documents, such as a birth certificate, are for staff only.
  if (!learner) access.push({ student: studentScope(viewer) });
  const file = await db.fileAsset.findFirst({ where: { id: (await params).id, institutionId: viewer.institutionId, OR: access } });
  if (!file) return missing();
  const bytes = await readStoredFile(file.storageKey);
  if (!bytes) return missing();
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": file.mime, "Content-Length": String(bytes.length), "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      "Content-Disposition": `attachment; filename="${file.name.replace(/[^\x20-\x7e]|["\\]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
    },
  });
}
