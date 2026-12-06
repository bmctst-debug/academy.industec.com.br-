import "server-only";
import { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { computeMatrix } from "./matrix";
import { EXPIRING_WINDOW_DAYS } from "@/lib/domain/matrix";

export type DashboardFilters = {
  contractId?: string;
  projectId?: string;
  unitId?: string;
  departmentId?: string;
  jobFunctionId?: string;
  category?: string;
  classification?: string;
  status?: string;
  from?: Date;
  to?: Date;
};

export async function dashboardData(orgId: string, scope: Prisma.MemberWhereInput, f: DashboardFilters, now = new Date()) {
  const memberWhere: Prisma.MemberWhereInput = {
    ...scope,
    organizationId: orgId,
    active: true,
    ...(f.contractId && { contractId: f.contractId }),
    ...(f.projectId && { projectId: f.projectId }),
    ...(f.unitId && { unitId: f.unitId }),
    ...(f.departmentId && { departmentId: f.departmentId }),
    ...(f.jobFunctionId && { jobFunctionId: f.jobFunctionId }),
  };
  const courseWhere: Prisma.CourseWhereInput = {
    organizationId: orgId,
    ...(f.category && { category: f.category }),
    ...(f.classification && { classification: f.classification as Prisma.EnumCourseClassificationFilter["equals"] }),
  };
  const period = f.from || f.to ? { gte: f.from, lte: f.to } : undefined;
  const enrollmentWhere: Prisma.EnrollmentWhereInput = {
    member: memberWhere,
    version: { course: courseWhere },
    status: f.status ? (f.status as Prisma.EnumEnrollmentStatusFilter["equals"]) : { not: "CANCELLED" },
    ...(period && { createdAt: period }),
  };
  const certWhere: Prisma.CertificateWhereInput = { organizationId: orgId, enrollment: { member: memberWhere, version: { course: courseWhere } }, ...(period && { issuedAt: period }) };
  const soon = new Date(now.getTime() + EXPIRING_WINDOW_DAYS * 86_400_000);

  const [members, courses, byStatus, certsValid, certsExpiring, certsExpired, completedForHours, avgScore, recentCerts] = await Promise.all([
    db.member.count({ where: memberWhere }),
    db.course.count({ where: { ...courseWhere, status: "PUBLISHED" } }),
    db.enrollment.groupBy({ by: ["status"], where: enrollmentWhere, _count: true }),
    db.certificate.count({ where: { ...certWhere, status: "VALID" } }),
    db.certificate.count({ where: { ...certWhere, status: "VALID", validUntil: { gte: now, lte: soon } } }),
    db.certificate.count({ where: { ...certWhere, status: "VALID", validUntil: { lt: now } } }),
    db.enrollment.findMany({ where: { ...enrollmentWhere, status: "COMPLETED" }, select: { completedAt: true, version: { select: { workloadHours: true } } } }),
    db.assessmentAttempt.aggregate({ where: { enrollment: enrollmentWhere, submittedAt: { not: null } }, _avg: { scorePercent: true } }),
    db.certificate.findMany({ where: certWhere, orderBy: { issuedAt: "desc" }, take: 6, select: { id: true, code: true, holderName: true, courseTitle: true, issuedAt: true, status: true, validUntil: true } }),
  ]);

  const count = (s: string) => byStatus.find((b) => b.status === s)?._count ?? 0;
  const hours = completedForHours.reduce((acc, e) => acc + Number(e.version.workloadHours ?? 0), 0);

  // Conclusões por mês (últimos 6 meses)
  const months: { label: string; key: string; concluidos: number; horas: number }[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push({ key: `${d.getFullYear()}-${d.getMonth()}`, label: d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""), concluidos: 0, horas: 0 });
  }
  for (const e of completedForHours) {
    if (!e.completedAt) continue;
    const m = months.find((x) => x.key === `${e.completedAt!.getFullYear()}-${e.completedAt!.getMonth()}`);
    if (m) {
      m.concluidos++;
      m.horas += Number(e.version.workloadHours ?? 0);
    }
  }

  const matrix = await computeMatrix(orgId, memberWhere, now);

  return {
    kpis: {
      members,
      courses,
      completed: count("COMPLETED"),
      inProgress: count("IN_PROGRESS") + count("AWAITING_PRACTICAL"),
      pending: count("ASSIGNED"),
      failed: count("FAILED"),
      certsValid,
      certsExpiring,
      certsExpired,
      compliance: matrix.compliance,
      hours: Math.round(hours * 10) / 10,
      avgScore: avgScore._avg.scorePercent ? Math.round(Number(avgScore._avg.scorePercent) * 10) / 10 : null,
    },
    statusChart: [
      { name: "Concluídos", value: count("COMPLETED"), color: "#78BE20" },
      { name: "Em andamento", value: count("IN_PROGRESS") + count("AWAITING_PRACTICAL"), color: "#3374B3" },
      { name: "Pendentes", value: count("ASSIGNED"), color: "#99B9D9" },
      { name: "Reprovados", value: count("FAILED"), color: "#C62828" },
    ],
    monthly: months.map(({ label, concluidos, horas }) => ({ label, concluidos, horas: Math.round(horas * 10) / 10 })),
    recentCerts,
    matrixSummary: {
      total: matrix.mandatoryCount,
      byStatus: matrix.cells.filter((c) => c.mandatory).reduce<Record<string, number>>((acc, c) => ((acc[c.status] = (acc[c.status] ?? 0) + 1), acc), {}),
    },
  };
}
