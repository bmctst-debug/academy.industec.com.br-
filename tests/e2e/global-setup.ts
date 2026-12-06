import { writeFileSync } from "node:fs";
import path from "node:path";
import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

/** Cria fixtures próprias do teste (curso curto e segunda empresa) sobre a base com seed. */
export default async function globalSetup() {
  const db = new PrismaClient();
  const org = await db.organization.findUniqueOrThrow({ where: { slug: "industec-demo" } });
  const colab = await db.member.findFirstOrThrow({ where: { organizationId: org.id, user: { email: "colaborador@demo.local" } } });
  const video = await db.asset.findFirst({ where: { organizationId: org.id, mimeType: "video/mp4" } });
  const stamp = Date.now().toString(36).toUpperCase();
  const course = await db.course.create({
    data: {
      organizationId: org.id, code: `E2E-${stamp}`, title: `Curso E2E ${stamp}`, category: "SSMA Industrial", classification: "CAPACITACAO_INTERNA", status: "PUBLISHED",
      versions: {
        create: {
          version: 1, status: "PUBLISHED", publishedAt: new Date(), workloadHours: 1, validityMonths: 12, passingScore: 70, maxAttempts: 2, timeLimitMinutes: 10,
          syllabus: "Conteúdo de teste automatizado", instructorName: "Instrutor E2E",
          modules: { create: [{ title: "Módulo E2E", order: 1, lessons: { create: [
            { title: "Leitura E2E", type: "TEXT", order: 1, minSeconds: 2, body: "## Texto de teste\n\nConteúdo." },
            ...(video ? [{ title: "Vídeo E2E", type: "VIDEO" as const, order: 2, assetId: video.id, durationSeconds: 24, minSeconds: 0 }] : []),
          ] } }] },
          questions: { create: [
            { type: "MULTIPLE_CHOICE", order: 1, statement: "Pergunta E2E 1", options: { create: [{ text: "Resposta certa 1", isCorrect: true, order: 1 }, { text: "Resposta errada 1", order: 2 }] } },
            { type: "TRUE_FALSE", order: 2, statement: "Pergunta E2E 2", options: { create: [{ text: "Verdadeiro", isCorrect: true, order: 1 }, { text: "Falso", order: 2 }] } },
          ] },
        },
      },
    },
    include: { versions: true },
  });
  const enrollment = await db.enrollment.create({ data: { memberId: colab.id, versionId: course.versions[0].id } });

  // Segunda empresa (isolamento multiempresa)
  const other = await db.organization.upsert({ where: { slug: "outra-empresa-e2e" }, update: {}, create: { name: "Outra Empresa (teste E2E)", slug: "outra-empresa-e2e", isDemo: true } });
  const pw = await bcrypt.hash("Segura@2026demo", 10);
  const u = await db.user.upsert({ where: { email: "outra@e2e.local" }, update: {}, create: { email: "outra@e2e.local", name: "Usuário Outra Empresa", passwordHash: pw, privacyAcceptedAt: new Date() } });
  await db.member.upsert({ where: { userId_organizationId: { userId: u.id, organizationId: other.id } }, update: {}, create: { userId: u.id, organizationId: other.id, role: "SSMA_ADMIN" } });

  const demoCert = await db.certificate.findFirstOrThrow({ where: { organizationId: org.id, status: "VALID" } });
  const demoEnrollment = await db.enrollment.findFirstOrThrow({ where: { member: { organizationId: org.id } } });
  writeFileSync(path.join(__dirname, ".fixtures.json"), JSON.stringify({ enrollmentId: enrollment.id, courseTitle: course.title, hasVideo: !!video, demoCertId: demoCert.id, demoCertCode: demoCert.code, demoEnrollmentId: demoEnrollment.id, videoAssetId: video?.id }));
  await db.$disconnect();
}
