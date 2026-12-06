import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { complianceRate, requirementStatus, type MatrixStatus } from "@/lib/domain/matrix";

export type MatrixCell = {
  memberId: string;
  memberName: string;
  registration: string | null;
  jobFunction: string | null;
  contract: string | null;
  courseId: string;
  courseCode: string;
  courseTitle: string;
  mandatory: boolean;
  periodicityMonths: number | null;
  basis: string | null;
  status: MatrixStatus;
  completedAt: Date | null;
  expiresAt: Date | null;
};

/** Calcula a matriz de capacitação para os colaboradores no escopo informado. */
export async function computeMatrix(orgId: string, memberWhere: Prisma.MemberWhereInput, now = new Date()) {
  const members = await db.member.findMany({
    where: { ...memberWhere, organizationId: orgId, active: true, jobFunctionId: { not: null } },
    include: { user: { select: { name: true } }, jobFunction: true, contract: true },
    orderBy: { user: { name: "asc" } },
  });
  const requirements = await db.trainingRequirement.findMany({
    where: { organizationId: orgId },
    include: { course: { select: { id: true, code: true, title: true } } },
  });
  const memberIds = members.map((m) => m.id);
  const [certs, openEnrollments] = await Promise.all([
    db.certificate.findMany({
      where: { organizationId: orgId, enrollment: { memberId: { in: memberIds } } },
      select: { completedAt: true, validUntil: true, status: true, enrollment: { select: { memberId: true, version: { select: { courseId: true } } } } },
    }),
    db.enrollment.findMany({
      where: { memberId: { in: memberIds }, status: { in: ["ASSIGNED", "IN_PROGRESS", "AWAITING_PRACTICAL"] } },
      select: { memberId: true, version: { select: { courseId: true } } },
    }),
  ]);
  const certKey = new Map<string, typeof certs>();
  for (const c of certs) {
    const k = `${c.enrollment.memberId}:${c.enrollment.version.courseId}`;
    certKey.set(k, [...(certKey.get(k) ?? []), c]);
  }
  const openKey = new Set(openEnrollments.map((o) => `${o.memberId}:${o.version.courseId}`));

  const cells: MatrixCell[] = [];
  for (const m of members) {
    // Requisito específico do contrato prevalece sobre o geral para o mesmo curso
    const applicable = requirements.filter((r) => r.jobFunctionId === m.jobFunctionId && (r.contractId === null || r.contractId === m.contractId));
    const byCourse = new Map<string, (typeof applicable)[number]>();
    for (const r of applicable) {
      const cur = byCourse.get(r.courseId);
      if (!cur || (cur.contractId === null && r.contractId !== null)) byCourse.set(r.courseId, r);
    }
    for (const r of byCourse.values()) {
      const k = `${m.id}:${r.courseId}`;
      const st = requirementStatus(certKey.get(k) ?? [], r.periodicityMonths, openKey.has(k), now);
      cells.push({
        memberId: m.id,
        memberName: m.user.name,
        registration: m.registration,
        jobFunction: m.jobFunction?.name ?? null,
        contract: m.contract?.code ?? null,
        courseId: r.courseId,
        courseCode: r.course.code,
        courseTitle: r.course.title,
        mandatory: r.mandatory,
        periodicityMonths: r.periodicityMonths,
        basis: r.basis,
        ...st,
      });
    }
  }
  const mandatory = cells.filter((c) => c.mandatory);
  return { cells, compliance: complianceRate(mandatory.map((c) => c.status)), mandatoryCount: mandatory.length };
}
