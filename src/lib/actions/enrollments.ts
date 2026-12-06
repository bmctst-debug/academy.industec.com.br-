"use server";

import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { requireOrg } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { memberScope } from "@/lib/scope";
import { publishedVersion } from "@/lib/services/access";
import { computeMatrix } from "@/lib/services/matrix";
import { recomputeEnrollment } from "@/lib/services/learning";

const enc = encodeURIComponent;
const back = (q: string) => redirect(`/app/turmas?${q}`);

async function assign(orgId: string, actorUserId: string, assignerMemberId: string | null, memberIds: string[], courseId: string, dueDate: Date | null) {
  const course = await db.course.findFirst({ where: { id: courseId, organizationId: orgId, status: "PUBLISHED" } });
  const version = course && (await publishedVersion(course.id));
  if (!course || !version) return { created: 0, skipped: memberIds.length };
  let created = 0;
  for (const memberId of memberIds) {
    const open = await db.enrollment.findFirst({ where: { memberId, version: { courseId }, status: { in: ["ASSIGNED", "IN_PROGRESS", "AWAITING_PRACTICAL"] } } });
    if (open) continue;
    const m = await db.member.findFirst({ where: { id: memberId, organizationId: orgId, active: true } });
    if (!m) continue;
    const e = await db.enrollment.create({ data: { memberId, versionId: version.id, assignedById: assignerMemberId, dueDate } });
    await notify({ organizationId: orgId, userId: m.userId, type: "COURSE_ASSIGNED", title: `Novo treinamento atribuído: ${course.title}`, body: dueDate ? `Prazo: ${dueDate.toLocaleDateString("pt-BR")}` : undefined, link: `/app/aprender/${e.id}` });
    await audit({ organizationId: orgId, actorUserId, action: "enrollment.assigned", entity: "Enrollment", entityId: e.id, data: { memberId, courseId } });
    created++;
  }
  return { created, skipped: memberIds.length - created };
}

export async function assignAction(fd: FormData) {
  const ctx = await requireOrg("enrollments.assign");
  const courseId = String(fd.get("courseId") ?? "");
  const memberIds = fd.getAll("memberIds").map(String);
  const due = fd.get("dueDate") ? new Date(`${fd.get("dueDate")}T23:59:59`) : null;
  if (!courseId || !memberIds.length) back(`error=${enc("Selecione o curso e ao menos um colaborador.")}`);
  // Restringe ao escopo visível do usuário
  const allowed = await db.member.findMany({ where: { ...memberScope(ctx), id: { in: memberIds } }, select: { id: true } });
  const r = await assign(ctx.orgId, ctx.user.id, ctx.member?.id ?? null, allowed.map((a) => a.id), courseId, due);
  back(`ok=${enc(`${r.created} matrícula(s) criada(s). ${r.skipped ? `${r.skipped} ignorada(s) (já matriculados ou inválidos).` : ""}`)}`);
}

/** Atribui automaticamente os treinamentos obrigatórios pendentes/vencidos/a vencer da matriz. */
export async function assignFromMatrixAction(fd: FormData) {
  const ctx = await requireOrg("enrollments.assign");
  const due = fd.get("dueDate") ? new Date(`${fd.get("dueDate")}T23:59:59`) : null;
  const { cells } = await computeMatrix(ctx.orgId, memberScope(ctx));
  const gaps = cells.filter((c) => c.mandatory && (c.status === "PENDENTE" || c.status === "VENCIDO" || c.status === "A_VENCER"));
  let created = 0;
  const byCourse = new Map<string, string[]>();
  for (const g of gaps) byCourse.set(g.courseId, [...(byCourse.get(g.courseId) ?? []), g.memberId]);
  for (const [courseId, members] of byCourse) created += (await assign(ctx.orgId, ctx.user.id, ctx.member?.id ?? null, members, courseId, due)).created;
  back(`ok=${enc(`${created} matrícula(s) criada(s) a partir da matriz (${gaps.length} lacuna(s) identificada(s)).`)}`);
}

export async function extraAttemptAction(fd: FormData) {
  const ctx = await requireOrg("enrollments.assign");
  const e = await db.enrollment.findFirst({ where: { id: String(fd.get("enrollmentId")), member: memberScope(ctx) } });
  if (!e) back(`error=${enc("Matrícula não encontrada.")}`);
  await db.enrollment.update({ where: { id: e!.id }, data: { extraAttempts: { increment: 1 }, ...(e!.status === "FAILED" && { status: "IN_PROGRESS" }) } });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "enrollment.extra_attempt", entity: "Enrollment", entityId: e!.id });
  back(`ok=${enc("Nova tentativa liberada.")}`);
}

export async function cancelEnrollmentAction(fd: FormData) {
  const ctx = await requireOrg("enrollments.assign");
  const e = await db.enrollment.findFirst({ where: { id: String(fd.get("enrollmentId")), member: memberScope(ctx), status: { not: "COMPLETED" } } });
  if (!e) back(`error=${enc("Matrícula não encontrada ou já concluída.")}`);
  await db.enrollment.update({ where: { id: e!.id }, data: { status: "CANCELLED" } });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "enrollment.cancelled", entity: "Enrollment", entityId: e!.id });
  back(`ok=${enc("Matrícula cancelada.")}`);
}

export async function recordPracticalAction(fd: FormData) {
  const ctx = await requireOrg("practical.record");
  if (!ctx.member) back(`error=${enc("Apenas usuários vinculados à empresa podem registrar prática.")}`);
  const e = await db.enrollment.findFirst({ where: { id: String(fd.get("enrollmentId")), member: memberScope(ctx), status: "AWAITING_PRACTICAL" } });
  const result = String(fd.get("result"));
  const performedAt = fd.get("performedAt") ? new Date(`${fd.get("performedAt")}T12:00:00`) : null;
  if (!e || !performedAt || !["APTO", "INAPTO"].includes(result)) back(`error=${enc("Preencha data e resultado da prática.")}`);
  if (performedAt! > new Date()) back(`error=${enc("A data da prática não pode ser futura.")}`);
  const rec = await db.practicalRecord.create({
    data: { enrollmentId: e!.id, instructorId: ctx.member!.id, performedAt: performedAt!, location: String(fd.get("location") ?? "") || null, result: result as "APTO" | "INAPTO", notes: String(fd.get("notes") ?? "") || null },
  });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "practical.recorded", entity: "PracticalRecord", entityId: rec.id, data: { result } });
  const status = await recomputeEnrollment(e!.id, ctx.user.id);
  back(`ok=${enc(result === "APTO" ? (status === "COMPLETED" ? "Prática registrada. Treinamento concluído e certificado emitido." : "Prática registrada.") : "Prática registrada como INAPTO. O colaborador permanece aguardando nova prática.")}`);
}
