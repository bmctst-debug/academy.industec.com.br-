import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "./db";

type Tx = Prisma.TransactionClient | typeof db;

export const NOTIFICATION_TYPES = {
  COURSE_ASSIGNED: "Curso atribuído",
  COURSE_COMPLETED: "Curso concluído",
  ASSESSMENT_FAILED: "Avaliação reprovada",
  CERTIFICATE_ISSUED: "Certificado emitido",
  CERTIFICATE_EXPIRING: "Certificado próximo do vencimento",
  CERTIFICATE_EXPIRED: "Certificado vencido",
  COURSE_UPDATED: "Atualização de curso",
  RECYCLING_REQUIRED: "Reciclagem necessária",
  TRAINING_PENDING: "Treinamento pendente",
} as const;

export type NotificationType = keyof typeof NOTIFICATION_TYPES;

/**
 * Cria notificação in-app. Canais externos (e-mail, WhatsApp, push) devem ser
 * plugados aqui — ver docs/INTEGRACOES.md.
 */
export async function notify(
  n: { organizationId: string; userId: string; type: NotificationType; title: string; body?: string; link?: string; dedupeKey?: string },
  tx: Tx = db,
) {
  if (n.dedupeKey) {
    await tx.notification.upsert({ where: { dedupeKey: n.dedupeKey }, update: {}, create: n });
  } else {
    await tx.notification.create({ data: n });
  }
}
