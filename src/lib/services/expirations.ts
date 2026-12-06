import "server-only";
import { db } from "@/lib/db";
import { notify } from "@/lib/notify";
import { EXPIRING_WINDOW_DAYS } from "@/lib/domain/matrix";
import { fmtDate } from "@/lib/domain/format";

/** Rotina diária: alertas de certificados a vencer / vencidos e prazos de treinamento. Idempotente (dedupeKey). */
export async function runExpirationAlerts(now = new Date()) {
  const soon = new Date(now.getTime() + EXPIRING_WINDOW_DAYS * 86_400_000);
  const certs = await db.certificate.findMany({
    where: { status: "VALID", validUntil: { not: null, lte: soon } },
    include: { enrollment: { include: { member: true } } },
  });
  let sent = 0;
  for (const c of certs) {
    const expired = c.validUntil! < now;
    const type = expired ? "CERTIFICATE_EXPIRED" : "CERTIFICATE_EXPIRING";
    await notify({
      organizationId: c.organizationId,
      userId: c.enrollment.member.userId,
      type,
      title: expired ? `Certificado vencido: ${c.courseTitle}` : `Certificado vence em ${fmtDate(c.validUntil)}: ${c.courseTitle}`,
      body: "Reciclagem necessária. Procure a equipe de SSMA.",
      link: "/app/certificados",
      dedupeKey: `${type}:${c.id}`,
    });
    sent++;
  }
  const overdue = await db.enrollment.findMany({
    where: { status: { in: ["ASSIGNED", "IN_PROGRESS"] }, dueDate: { lt: now } },
    include: { member: true, version: { include: { course: true } } },
  });
  for (const e of overdue) {
    await notify({
      organizationId: e.member.organizationId,
      userId: e.member.userId,
      type: "TRAINING_PENDING",
      title: `Treinamento com prazo vencido: ${e.version.course.title}`,
      link: `/app/aprender/${e.id}`,
      dedupeKey: `TRAINING_PENDING:${e.id}`,
    });
    sent++;
  }
  return { certificates: certs.length, overdueEnrollments: overdue.length, notifications: sent };
}
