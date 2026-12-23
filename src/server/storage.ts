import "server-only";
import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import type { Prisma } from "@/generated/prisma/client";
import { inspectFile } from "@/lib/file-type";
import { UserError } from "./action";
import { db } from "./db";
import type { Member } from "./viewer";

/**
 * Private file storage: a private Supabase bucket when configured, otherwise the database,
 * so files survive on hosts without a permanent disk. Files are only ever served by /api/files/[id], which checks access.
 */
const MAX_BYTES = 4 * 1024 * 1024;

function bucket() {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, SUPABASE_BUCKET } = process.env;
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return null;
  return createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } }).storage.from(SUPABASE_BUCKET || "eduvance-files");
}

type Links = Pick<Prisma.FileAssetUncheckedCreateInput, "studentId" | "assignmentId" | "submissionId" | "portfolioItemId" | "label">;

export async function saveFile(viewer: Member, file: File, links: Links) {
  if (file.size > MAX_BYTES) throw new UserError("Files can be up to 4 MB.", "file");
  const bytes = Buffer.from(await file.arrayBuffer());
  const type = inspectFile(bytes, file.name);
  if (!type) throw new UserError("Upload a PDF, PNG, JPEG, Word (.docx) or plain text file.", "file");
  const storageKey = `${viewer.institutionId}/${randomUUID()}.${type.ext}`;
  const store = bucket();
  if (store) {
    const { error } = await store.upload(storageKey, bytes, { contentType: type.mime });
    if (error) throw new Error(`Storage upload failed: ${error.message}`);
  }
  const name = file.name.replace(/[^\p{L}\p{N}\p{M} ._()-]/gu, "_").slice(0, 120) || `file.${type.ext}`;
  return db.fileAsset.create({
    data: { ...links, institutionId: viewer.institutionId, uploadedById: viewer.id, name, mime: type.mime, size: file.size, storageKey, blob: store ? undefined : { create: { data: bytes } } },
  });
}

export async function readStoredFile(storageKey: string): Promise<Buffer | null> {
  const store = bucket();
  if (store) {
    const { data } = await store.download(storageKey);
    if (data) return Buffer.from(await data.arrayBuffer());
  }
  // Also covers files saved before a bucket was configured.
  const blob = await db.fileBlob.findUnique({ where: { storageKey } });
  return blob && Buffer.from(blob.data);
}

/** Contents kept in the database are deleted together with their FileAsset row. */
export async function deleteStoredFile(storageKey: string) {
  await bucket()?.remove([storageKey]);
}
