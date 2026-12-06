"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireOrg } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { ownEnrollment, publishedVersion } from "@/lib/services/access";
import { recomputeEnrollment } from "@/lib/services/learning";
import { isLessonSatisfied } from "@/lib/domain/progress";
import { attemptsRemaining, buildLayout, DEADLINE_GRACE_MS, grade, type LayoutItem } from "@/lib/domain/assessment";

export async function selfEnrollAction(formData: FormData) {
  const ctx = await requireOrg("learn");
  const courseId = String(formData.get("courseId"));
  const course = await db.course.findFirst({ where: { id: courseId, organizationId: ctx.orgId, status: "PUBLISHED" } });
  const version = course && (await publishedVersion(course.id));
  if (!course || !version || !ctx.member) redirect(`/app/cursos?error=${encodeURIComponent("Curso indisponível.")}`);
  const existing = await db.enrollment.findFirst({ where: { memberId: ctx.member!.id, version: { courseId }, status: { in: ["ASSIGNED", "IN_PROGRESS", "AWAITING_PRACTICAL"] } } });
  if (existing) redirect(`/app/aprender/${existing.id}`);
  if (!course!.selfEnroll) redirect(`/app/cursos/${courseId}?error=${encodeURIComponent("Este curso é atribuído pela gestão de SSMA. Solicite sua inscrição.")}`);
  const e = await db.enrollment.create({ data: { memberId: ctx.member!.id, versionId: version!.id, status: "IN_PROGRESS", startedAt: new Date() } });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "enrollment.self_enrolled", entity: "Enrollment", entityId: e.id });
  redirect(`/app/aprender/${e.id}`);
}

export async function completeLessonAction(formData: FormData) {
  const ctx = await requireOrg("learn");
  const enrollmentId = String(formData.get("enrollmentId"));
  const lessonId = String(formData.get("lessonId"));
  const e = await ownEnrollment(ctx, enrollmentId);
  if (!e) redirect("/app/meus-cursos");
  const lesson = await db.lesson.findFirst({ where: { id: lessonId, module: { versionId: e!.versionId } } });
  const p = lesson && (await db.lessonProgress.findUnique({ where: { enrollmentId_lessonId: { enrollmentId, lessonId } } }));
  const back = `/app/aprender/${enrollmentId}?aula=${lessonId}`;
  if (!lesson || !p) redirect(`${back}&error=${encodeURIComponent("Estude o conteúdo antes de concluir a aula.")}`);
  if (!p!.completedAt) {
    if (lesson!.type === "VIDEO" || !isLessonSatisfied(p!, lesson!)) {
      redirect(`${back}&error=${encodeURIComponent(lesson!.type === "VIDEO" ? "Assista ao menos 90% do vídeo para concluir." : `Tempo mínimo de estudo: ${Math.ceil(lesson!.minSeconds / 60)} min. Continue estudando o material.`)}`);
    }
    await db.lessonProgress.update({ where: { id: p!.id }, data: { completedAt: new Date() } });
  }
  await recomputeEnrollment(enrollmentId, ctx.user.id);
  // Avança para a próxima aula
  const lessons = await db.lesson.findMany({ where: { module: { versionId: e!.versionId } }, orderBy: [{ module: { order: "asc" } }, { order: "asc" }], select: { id: true } });
  const idx = lessons.findIndex((l) => l.id === lessonId);
  const next = lessons[idx + 1];
  redirect(next ? `/app/aprender/${enrollmentId}?aula=${next.id}` : `/app/aprender/${enrollmentId}?fim=1`);
}

export async function startAttemptAction(formData: FormData) {
  const ctx = await requireOrg("learn");
  const enrollmentId = String(formData.get("enrollmentId"));
  const e = await ownEnrollment(ctx, enrollmentId);
  if (!e) redirect("/app/meus-cursos");
  const base = `/app/aprender/${enrollmentId}/avaliacao`;
  const fail = (m: string) => redirect(`${base}?error=${encodeURIComponent(m)}`);
  if (!["IN_PROGRESS", "ASSIGNED"].includes(e!.status)) fail("Não há avaliação disponível para esta matrícula.");

  const version = await db.courseVersion.findUniqueOrThrow({
    where: { id: e!.versionId },
    include: { modules: { include: { lessons: { select: { id: true } } } }, questions: { where: { active: true }, include: { options: { orderBy: { order: "asc" } } }, orderBy: { order: "asc" } } },
  });
  const lessonIds = version.modules.flatMap((m) => m.lessons.map((l) => l.id));
  const done = await db.lessonProgress.count({ where: { enrollmentId, lessonId: { in: lessonIds }, completedAt: { not: null } } });
  if (done < lessonIds.length) fail("Conclua todas as aulas antes de iniciar a avaliação.");
  if (!version.questions.length) fail("Avaliação ainda não configurada para este curso.");

  const attempts = await db.assessmentAttempt.findMany({ where: { enrollmentId }, orderBy: { number: "asc" } });
  if (attempts.some((a) => a.passed)) fail("Você já foi aprovado nesta avaliação.");
  const open = attempts.find((a) => !a.submittedAt && (!a.deadline || a.deadline.getTime() + DEADLINE_GRACE_MS > Date.now()));
  if (open) redirect(`${base}?tentativa=${open.id}`);
  if (attemptsRemaining(version.maxAttempts, e!.extraAttempts, attempts.length) <= 0) fail("Número máximo de tentativas atingido.");

  const layout = buildLayout(version.questions, version);
  const now = new Date();
  const attempt = await db.assessmentAttempt.create({
    data: {
      enrollmentId,
      number: attempts.length + 1,
      layout: layout as unknown as Prisma.InputJsonValue,
      startedAt: now,
      deadline: version.timeLimitMinutes ? new Date(now.getTime() + version.timeLimitMinutes * 60_000) : null,
    },
  });
  await recomputeEnrollment(enrollmentId, ctx.user.id);
  redirect(`${base}?tentativa=${attempt.id}`);
}

export async function submitAttemptAction(formData: FormData) {
  const ctx = await requireOrg("learn");
  const attemptId = String(formData.get("attemptId"));
  const attempt = await db.assessmentAttempt.findFirst({
    where: { id: attemptId, enrollment: { memberId: ctx.member?.id ?? "__none__" } },
    include: { enrollment: { include: { version: { include: { course: true } } } } },
  });
  if (!attempt) redirect("/app/meus-cursos");
  const base = `/app/aprender/${attempt!.enrollmentId}/avaliacao`;
  if (attempt!.submittedAt) redirect(`${base}?resultado=${attempt!.id}`);

  const layout = attempt!.layout as unknown as LayoutItem[];
  const late = attempt!.deadline && Date.now() > attempt!.deadline.getTime() + DEADLINE_GRACE_MS;
  const answers: Record<string, string> = {};
  if (!late) for (const item of layout) {
    const v = formData.get(`q_${item.questionId}`);
    if (typeof v === "string") answers[item.questionId] = v;
  }
  const options = await db.option.findMany({ where: { questionId: { in: layout.map((l) => l.questionId) }, isCorrect: true }, select: { id: true, questionId: true } });
  const correctBy: Record<string, string[]> = {};
  for (const o of options) (correctBy[o.questionId] ??= []).push(o.id);
  const version = attempt!.enrollment.version;
  const result = grade(layout, answers, correctBy, version.passingScore);

  await db.$transaction(async (tx) => {
    // Grava somente se ainda não foi submetida (evita corrida em duplo envio)
    const upd = await tx.assessmentAttempt.updateMany({ where: { id: attempt!.id, submittedAt: null }, data: { submittedAt: new Date(), scorePercent: result.scorePercent, passed: result.passed } });
    if (upd.count === 0) return;
    await tx.attemptAnswer.createMany({ data: result.perQuestion.map((p) => ({ attemptId: attempt!.id, questionId: p.questionId, optionId: p.optionId, correct: p.correct })) });
    await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: result.passed ? "assessment.passed" : "assessment.failed", entity: "AssessmentAttempt", entityId: attempt!.id, data: { score: result.scorePercent, late: !!late } }, tx);
    if (!result.passed) {
      const used = await tx.assessmentAttempt.count({ where: { enrollmentId: attempt!.enrollmentId } });
      const remaining = attemptsRemaining(version.maxAttempts, attempt!.enrollment.extraAttempts, used);
      await notify({ organizationId: ctx.orgId, userId: ctx.user.id, type: "ASSESSMENT_FAILED", title: `Avaliação não atingiu a nota mínima: ${version.course.title}`, body: remaining ? `Você ainda tem ${remaining} tentativa(s).` : "Tentativas esgotadas. Procure o instrutor.", link: base }, tx);
      if (remaining === 0) await tx.enrollment.update({ where: { id: attempt!.enrollmentId }, data: { status: "FAILED" } });
    }
  });
  if (result.passed) await recomputeEnrollment(attempt!.enrollmentId, ctx.user.id);
  revalidatePath("/app");
  redirect(`${base}?resultado=${attempt!.id}`);
}

export async function signAcceptAction(formData: FormData) {
  const ctx = await requireOrg();
  const signatureId = String(formData.get("signatureId"));
  const { clientInfo } = await import("@/lib/auth");
  const sig = await db.signature.findFirst({ where: { id: signatureId, status: "PENDING", certificate: { organizationId: ctx.orgId } }, include: { certificate: true } });
  const allowed = sig && (sig.signerUserId ? sig.signerUserId === ctx.user.id : sig.signerRole === "RESPONSAVEL" && ctx.can("certificates.manage"));
  if (!sig || !allowed || sig.certificate.status !== "VALID") redirect(`/app/certificados?error=${encodeURIComponent("Registro de aceite indisponível.")}`);
  const info = await clientInfo();
  await db.$transaction(async (tx) => {
    await tx.signature.update({
      where: { id: sig!.id },
      data: {
        status: "SIGNED",
        signedAt: new Date(),
        signerUserId: ctx.user.id,
        evidence: { method: "INTERNAL_ACCEPT", authentication: "sessao-autenticada-email-senha", userId: ctx.user.id, email: ctx.user.email, sessionId: ctx.sessionId, ip: info.ip, userAgent: info.userAgent, documentSha256: sig!.documentSha256 },
      },
    });
    await tx.certificateEvent.create({ data: { certificateId: sig!.certificateId, type: "SIGNED", actorUserId: ctx.user.id, reason: sig!.signerRole } });
    await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "signature.accepted", entity: "Signature", entityId: sig!.id, data: { role: sig!.signerRole }, ip: info.ip }, tx);
  });
  redirect(`/app/certificados?ok=${encodeURIComponent("Aceite registrado com sucesso.")}`);
}

export async function markNotificationsReadAction() {
  const ctx = await requireOrg();
  await db.notification.updateMany({ where: { userId: ctx.user.id, organizationId: ctx.orgId, readAt: null }, data: { readAt: new Date() } });
  revalidatePath("/app", "layout");
  redirect("/app/notificacoes");
}
