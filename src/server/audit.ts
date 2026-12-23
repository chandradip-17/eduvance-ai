import type { Prisma } from "@/generated/prisma/client";
import { db, type Tx } from "./db";

export async function audit(
  actor: { id: string | null; institutionId: string | null },
  action: string,
  entity: string,
  entityId?: string,
  metadata?: Prisma.InputJsonObject,
  client: Tx = db,
) {
  await client.auditLog.create({
    data: { actorId: actor.id, institutionId: actor.institutionId, action, entity, entityId, metadata },
  });
}
