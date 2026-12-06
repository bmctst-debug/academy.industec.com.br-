import type { Prisma } from "@prisma/client";
import { db } from "./db";

type Tx = Prisma.TransactionClient | typeof db;

export async function audit(
  entry: { organizationId?: string | null; actorUserId?: string | null; action: string; entity: string; entityId?: string | null; data?: Prisma.InputJsonValue; ip?: string | null },
  tx: Tx = db,
) {
  await tx.auditLog.create({
    data: {
      organizationId: entry.organizationId ?? null,
      actorUserId: entry.actorUserId ?? null,
      action: entry.action,
      entity: entry.entity,
      entityId: entry.entityId ?? null,
      data: entry.data,
      ip: entry.ip ?? null,
    },
  });
}
