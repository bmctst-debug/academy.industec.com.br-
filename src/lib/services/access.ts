import "server-only";
import { db } from "@/lib/db";
import type { OrgContext } from "@/lib/auth";

/** Matrícula do próprio usuário na organização ativa (ou null). */
export async function ownEnrollment(ctx: OrgContext, enrollmentId: string) {
  if (!ctx.member) return null;
  return db.enrollment.findFirst({ where: { id: enrollmentId, memberId: ctx.member.id, member: { organizationId: ctx.orgId } } });
}

/** Última versão publicada do curso (o que o colaborador realiza). */
export async function publishedVersion(courseId: string) {
  return db.courseVersion.findFirst({ where: { courseId, status: "PUBLISHED" }, orderBy: { version: "desc" } });
}
