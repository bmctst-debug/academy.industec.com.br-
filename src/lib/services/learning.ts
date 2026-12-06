import "server-only";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";
import { storage } from "@/lib/storage";
import { env } from "@/lib/env";
import { certificateCode, sha256 } from "@/lib/crypto";
import { addMonths, maskCpfLast4 } from "@/lib/domain/format";
import { evaluateCompletion } from "@/lib/domain/progress";
import { renderCertificatePdf } from "./certificate-pdf";

const enrollmentInclude = {
  member: { include: { user: true, organization: true } },
  version: {
    include: {
      course: true,
      modules: { include: { lessons: { select: { id: true } } } },
      _count: { select: { questions: { where: { active: true } } } },
    },
  },
  progress: { select: { lessonId: true, completedAt: true } },
  attempts: { select: { passed: true, scorePercent: true, submittedAt: true } },
  practical: { select: { result: true, performedAt: true } },
  certificates: { select: { id: true, status: true } },
} satisfies Prisma.EnrollmentInclude;

/**
 * Reavalia a matrícula após qualquer evento (aula concluída, prova, prática).
 * Se todos os critérios forem cumpridos, conclui e emite o certificado automaticamente.
 */
export async function recomputeEnrollment(enrollmentId: string, actorUserId?: string) {
  const e = await db.enrollment.findUniqueOrThrow({ where: { id: enrollmentId }, include: enrollmentInclude });
  if (e.status === "COMPLETED" || e.status === "CANCELLED") return e.status;

  const lessonIds = new Set(e.version.modules.flatMap((m) => m.lessons.map((l) => l.id)));
  const completed = e.progress.filter((p) => p.completedAt && lessonIds.has(p.lessonId)).length;
  const passed = e.attempts.some((a) => a.passed);
  const practicalApproved = e.practical.some((p) => p.result === "APTO");

  const outcome = evaluateCompletion({
    lessonsTotal: lessonIds.size,
    lessonsCompleted: completed,
    requiresAssessment: e.version.requiresAssessment,
    hasQuestions: e.version._count.questions > 0,
    passedAssessment: passed,
    requiresPractical: e.version.requiresPractical,
    practicalApproved,
  });

  if (outcome === "IN_PROGRESS") {
    if (e.status === "ASSIGNED" && (completed > 0 || e.attempts.length > 0)) {
      await db.enrollment.update({ where: { id: e.id }, data: { status: "IN_PROGRESS", startedAt: e.startedAt ?? new Date() } });
      return "IN_PROGRESS";
    }
    return e.status;
  }

  const now = new Date();
  if (outcome === "AWAITING_PRACTICAL") {
    await db.enrollment.update({ where: { id: e.id }, data: { status: "AWAITING_PRACTICAL", theoryCompletedAt: e.theoryCompletedAt ?? now, startedAt: e.startedAt ?? now } });
    return "AWAITING_PRACTICAL";
  }

  // COMPLETED
  const completedAt = now;
  await db.enrollment.update({
    where: { id: e.id },
    data: { status: "COMPLETED", completedAt, theoryCompletedAt: e.theoryCompletedAt ?? now, startedAt: e.startedAt ?? now },
  });
  await audit({ organizationId: e.member.organizationId, actorUserId: actorUserId ?? e.member.userId, action: "enrollment.completed", entity: "Enrollment", entityId: e.id });
  await notify({
    organizationId: e.member.organizationId,
    userId: e.member.userId,
    type: "COURSE_COMPLETED",
    title: `Você concluiu: ${e.version.course.title}`,
    link: "/app/certificados",
  });
  if (!e.certificates.some((c) => c.status === "VALID")) {
    await issueCertificate(e.id, actorUserId ?? null);
  }
  return "COMPLETED";
}

export async function issueCertificate(enrollmentId: string, actorUserId: string | null, opts?: { replacesId?: string; holderNameOverride?: string }) {
  const e = await db.enrollment.findUniqueOrThrow({ where: { id: enrollmentId }, include: enrollmentInclude });
  if (e.status !== "COMPLETED" || !e.completedAt) throw new Error("Certificado só pode ser emitido para matrícula concluída.");
  const v = e.version;
  const bestScore = e.attempts.filter((a) => a.passed && a.scorePercent !== null).map((a) => Number(a.scorePercent)).sort((a, b) => b - a)[0] ?? null;

  const code = certificateCode();
  const issuedAt = new Date();
  const validUntil = v.validityMonths ? addMonths(e.completedAt, v.validityMonths) : null;
  const holderName = opts?.holderNameOverride ?? e.member.user.name;
  const holderDocMasked = maskCpfLast4(e.member.cpfLast4);
  const validationUrl = `${env.appUrl}/validar/${code}`;

  const pdf = await renderCertificatePdf({
    code,
    holderName,
    holderDocMasked,
    courseCode: v.course.code,
    courseTitle: v.course.title,
    courseVersion: v.version,
    workloadHours: v.workloadHours ? Number(v.workloadHours) : null,
    modality: v.modality,
    syllabus: v.syllabus,
    normativeReferences: v.normativeReferences,
    instructorName: v.instructorName,
    technicalResponsible: v.technicalResponsible,
    organizationName: e.member.organization.name,
    startedAt: e.startedAt,
    completedAt: e.completedAt,
    issuedAt,
    validUntil,
    scorePercent: bestScore,
    validationUrl,
  });
  const pdfSha256 = sha256(pdf);
  const key = `${e.member.organizationId}/certificates/${code}.pdf`;
  await storage().put(key, pdf, "application/pdf");

  const cert = await db.$transaction(async (tx) => {
    if (opts?.replacesId) {
      await tx.certificate.update({ where: { id: opts.replacesId }, data: { status: "REPLACED", statusReason: `Substituído por ${code}` } });
      await tx.certificateEvent.create({ data: { certificateId: opts.replacesId, type: "REPLACED", actorUserId, reason: `Substituído por ${code}` } });
    }
    const c = await tx.certificate.create({
      data: {
        code,
        organizationId: e.member.organizationId,
        enrollmentId: e.id,
        holderName,
        holderDocMasked,
        courseCode: v.course.code,
        courseTitle: v.course.title,
        courseVersion: v.version,
        workloadHours: v.workloadHours,
        syllabus: v.syllabus,
        modality: v.modality,
        instructorName: v.instructorName,
        technicalResponsible: v.technicalResponsible,
        startedAt: e.startedAt,
        completedAt: e.completedAt!,
        issuedAt,
        validUntil,
        scorePercent: bestScore,
        pdfStorageKey: key,
        pdfSha256,
        replacesId: opts?.replacesId ?? null,
        events: { create: { type: opts?.replacesId ? "REISSUED" : "ISSUED", actorUserId } },
        signatures: {
          create: [
            { signerRole: "PARTICIPANTE", signerUserId: e.member.userId, signerName: holderName, documentSha256: pdfSha256 },
            ...(v.technicalResponsible ? [{ signerRole: "RESPONSAVEL", signerName: v.technicalResponsible, documentSha256: pdfSha256 }] : []),
          ],
        },
      },
    });
    await audit({ organizationId: e.member.organizationId, actorUserId, action: opts?.replacesId ? "certificate.reissued" : "certificate.issued", entity: "Certificate", entityId: c.id, data: { code, sha256: pdfSha256 } }, tx);
    await notify({ organizationId: e.member.organizationId, userId: e.member.userId, type: "CERTIFICATE_ISSUED", title: `Certificado emitido: ${v.course.title}`, body: `Código ${code}`, link: "/app/certificados" }, tx);
    return c;
  });
  return cert;
}
