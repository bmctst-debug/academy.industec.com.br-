"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { db } from "@/lib/db";
import { requireOrg, type OrgContext } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { notify } from "@/lib/notify";

const enc = encodeURIComponent;
const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() ? v.trim() : null;
};
const int = (fd: FormData, k: string) => {
  const v = str(fd, k);
  return v === null ? null : Number.parseInt(v, 10);
};
const page = (courseId: string, tab: string, q = "") => `/app/admin/cursos/${courseId}?aba=${tab}${q}`;

async function ctxCourse(courseId: string): Promise<{ ctx: OrgContext; course: Prisma.CourseGetPayload<{ include: { versions: true } }> }> {
  const ctx = await requireOrg("courses.manage");
  const course = await db.course.findFirst({ where: { id: courseId, organizationId: ctx.orgId }, include: { versions: { orderBy: { version: "desc" } } } });
  if (!course) redirect(`/app/admin/cursos?error=${enc("Curso não encontrado.")}`);
  return { ctx, course: course! };
}

/** Garante que a edição só ocorre sobre a versão em RASCUNHO do curso (histórico publicado é imutável). */
async function draftVersion(courseId: string, tab: string) {
  const { ctx, course } = await ctxCourse(courseId);
  const draft = course.versions[0];
  if (!draft || draft.status !== "DRAFT") redirect(page(courseId, tab, `&error=${enc("A versão atual está publicada. Crie uma nova versão para editar.")}`));
  return { ctx, course, draft: draft! };
}

const CourseSchema = z.object({
  code: z.string().trim().min(2).max(30).regex(/^[A-Za-z0-9._-]+$/, "Código: use letras, números, ponto, hífen ou sublinhado."),
  title: z.string().trim().min(3).max(200),
  category: z.string().trim().min(2).max(80),
  classification: z.enum(["INFORMATIVO", "CONSCIENTIZACAO", "CAPACITACAO_INTERNA", "REGULAMENTAR", "TEORICO", "PRATICO", "RECICLAGEM", "ESPECIFICO_CLIENTE"]),
});

export async function createCourseAction(fd: FormData) {
  const ctx = await requireOrg("courses.manage");
  const p = CourseSchema.safeParse({ code: fd.get("code"), title: fd.get("title"), category: fd.get("category"), classification: fd.get("classification") });
  if (!p.success) redirect(`/app/admin/cursos?error=${enc(p.error.issues[0].message)}`);
  const code = p.data!.code.toUpperCase();
  if (await db.course.findFirst({ where: { organizationId: ctx.orgId, code } })) redirect(`/app/admin/cursos?error=${enc("Já existe curso com esse código.")}`);
  const course = await db.course.create({
    data: { ...p.data!, code, organizationId: ctx.orgId, versions: { create: { version: 1, createdById: ctx.user.id, instructorName: ctx.user.name } } },
  });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "course.created", entity: "Course", entityId: course.id, data: { code } });
  redirect(page(course.id, "dados", `&ok=${enc("Curso criado. Complete os dados e o conteúdo.")}`));
}

export async function updateCourseAction(fd: FormData) {
  const courseId = String(fd.get("courseId"));
  const { ctx } = await ctxCourse(courseId);
  const p = CourseSchema.omit({ code: true }).safeParse({ title: fd.get("title"), category: fd.get("category"), classification: fd.get("classification") });
  if (!p.success) redirect(page(courseId, "dados", `&error=${enc(p.error.issues[0].message)}`));
  await db.course.update({ where: { id: courseId }, data: { ...p.data!, selfEnroll: fd.get("selfEnroll") === "on" } });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "course.updated", entity: "Course", entityId: courseId, data: p.data! });
  redirect(page(courseId, "dados", `&ok=${enc("Dados do curso salvos.")}`));
}

export async function updateVersionAction(fd: FormData) {
  const courseId = String(fd.get("courseId"));
  const { ctx, draft } = await draftVersion(courseId, "dados");
  const workload = str(fd, "workloadHours");
  const data = {
    objective: str(fd, "objective"),
    targetAudience: str(fd, "targetAudience"),
    prerequisites: str(fd, "prerequisites"),
    workloadHours: workload ? Number(workload.replace(",", ".")) : null,
    syllabus: str(fd, "syllabus"),
    normativeReferences: str(fd, "normativeReferences"),
    modality: (str(fd, "modality") ?? "EAD") as "EAD" | "PRESENCIAL" | "SEMIPRESENCIAL",
    instructorName: str(fd, "instructorName"),
    technicalResponsible: str(fd, "technicalResponsible"),
    validityMonths: int(fd, "validityMonths"),
    passingScore: int(fd, "passingScore") ?? 70,
    maxAttempts: int(fd, "maxAttempts") ?? 3,
    timeLimitMinutes: int(fd, "timeLimitMinutes"),
    questionsPerAttempt: int(fd, "questionsPerAttempt"),
    shuffleQuestions: fd.get("shuffleQuestions") === "on",
    shuffleOptions: fd.get("shuffleOptions") === "on",
    requiresAssessment: fd.get("requiresAssessment") === "on",
    requiresPractical: fd.get("requiresPractical") === "on",
    practicalRequirements: str(fd, "practicalRequirements"),
    approvalCriteria: str(fd, "approvalCriteria"),
    changeNotes: str(fd, "changeNotes"),
    reviewedAt: str(fd, "reviewedAt") ? new Date(`${str(fd, "reviewedAt")}T12:00:00`) : null,
  };
  const check = z.object({
    workloadHours: z.number().positive().max(2000).nullable(),
    passingScore: z.number().int().min(0).max(100),
    maxAttempts: z.number().int().min(1).max(20),
    validityMonths: z.number().int().positive().max(240).nullable(),
    timeLimitMinutes: z.number().int().positive().max(600).nullable(),
    questionsPerAttempt: z.number().int().positive().max(500).nullable(),
  }).safeParse(data);
  if (!check.success) redirect(page(courseId, "dados", `&error=${enc(`Valor inválido em: ${check.error.issues[0].path.join(".")}`)}`));
  await db.courseVersion.update({ where: { id: draft.id }, data });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "course_version.updated", entity: "CourseVersion", entityId: draft.id });
  redirect(page(courseId, "dados", `&ok=${enc("Parâmetros da versão salvos.")}`));
}

// ───────── Módulos e aulas ─────────

export async function addModuleAction(fd: FormData) {
  const courseId = String(fd.get("courseId"));
  const { draft } = await draftVersion(courseId, "conteudo");
  const title = str(fd, "title");
  if (!title) redirect(page(courseId, "conteudo", `&error=${enc("Informe o título do módulo.")}`));
  const count = await db.module.count({ where: { versionId: draft.id } });
  await db.module.create({ data: { versionId: draft.id, title: title!, order: count + 1 } });
  redirect(page(courseId, "conteudo"));
}

export async function deleteModuleAction(fd: FormData) {
  const courseId = String(fd.get("courseId"));
  const { draft } = await draftVersion(courseId, "conteudo");
  await db.module.deleteMany({ where: { id: String(fd.get("moduleId")), versionId: draft.id } });
  redirect(page(courseId, "conteudo", `&ok=${enc("Módulo removido.")}`));
}

export async function moveAction(fd: FormData) {
  const courseId = String(fd.get("courseId"));
  const { draft } = await draftVersion(courseId, "conteudo");
  const kind = String(fd.get("kind"));
  const id = String(fd.get("id"));
  const dir = fd.get("dir") === "up" ? -1 : 1;
  if (kind === "module") {
    const list = await db.module.findMany({ where: { versionId: draft.id }, orderBy: { order: "asc" } });
    const i = list.findIndex((m) => m.id === id);
    const j = i + dir;
    if (i >= 0 && j >= 0 && j < list.length) {
      [list[i], list[j]] = [list[j], list[i]];
      await db.$transaction(list.map((m, k) => db.module.update({ where: { id: m.id }, data: { order: k + 1 } })));
    }
  } else {
    const lesson = await db.lesson.findFirst({ where: { id, module: { versionId: draft.id } } });
    if (lesson) {
      const list = await db.lesson.findMany({ where: { moduleId: lesson.moduleId }, orderBy: { order: "asc" } });
      const i = list.findIndex((m) => m.id === id);
      const j = i + dir;
      if (j >= 0 && j < list.length) {
        [list[i], list[j]] = [list[j], list[i]];
        await db.$transaction(list.map((m, k) => db.lesson.update({ where: { id: m.id }, data: { order: k + 1 } })));
      }
    }
  }
  redirect(page(courseId, "conteudo"));
}

export async function saveLessonAction(fd: FormData) {
  const courseId = String(fd.get("courseId"));
  const { ctx, draft } = await draftVersion(courseId, "conteudo");
  const lessonId = str(fd, "lessonId");
  const moduleId = String(fd.get("moduleId"));
  const mod = await db.module.findFirst({ where: { id: moduleId, versionId: draft.id } });
  if (!mod) redirect(page(courseId, "conteudo", `&error=${enc("Módulo inválido.")}`));
  const type = String(fd.get("type")) as "VIDEO" | "PDF" | "TEXT";
  const title = str(fd, "title");
  if (!title || !["VIDEO", "PDF", "TEXT"].includes(type)) redirect(page(courseId, "conteudo", `&error=${enc("Informe título e tipo da aula.")}`));
  const assetId = str(fd, "assetId");
  const captionsAssetId = str(fd, "captionsAssetId");
  for (const a of [assetId, captionsAssetId]) {
    if (a && !(await db.asset.findFirst({ where: { id: a, organizationId: ctx.orgId } }))) redirect(page(courseId, "conteudo", `&error=${enc("Arquivo inválido.")}`));
  }
  const data = {
    title: title!,
    type,
    body: str(fd, "body"),
    assetId: type === "TEXT" ? null : assetId,
    captionsAssetId: type === "VIDEO" ? captionsAssetId : null,
    durationSeconds: type === "VIDEO" ? int(fd, "durationSeconds") : null,
    minSeconds: Math.max(0, Math.min(36000, (int(fd, "minMinutes") ?? 1) * 60)),
  };
  if (lessonId) {
    const existing = await db.lesson.findFirst({ where: { id: lessonId, module: { versionId: draft.id } } });
    if (!existing) redirect(page(courseId, "conteudo"));
    const keepAsset = data.assetId === null && type !== "TEXT";
    const sameAsset = keepAsset || data.assetId === existing!.assetId;
    await db.lesson.update({
      where: { id: lessonId },
      data: {
        ...data,
        ...(keepAsset ? { assetId: existing!.assetId } : {}),
        ...(type === "VIDEO" && data.durationSeconds === null && sameAsset ? { durationSeconds: existing!.durationSeconds } : {}),
      },
    });
  } else {
    const count = await db.lesson.count({ where: { moduleId } });
    await db.lesson.create({ data: { ...data, moduleId, order: count + 1 } });
  }
  redirect(page(courseId, "conteudo", `&ok=${enc("Aula salva.")}`));
}

export async function deleteLessonAction(fd: FormData) {
  const courseId = String(fd.get("courseId"));
  const { draft } = await draftVersion(courseId, "conteudo");
  await db.lesson.deleteMany({ where: { id: String(fd.get("lessonId")), module: { versionId: draft.id } } });
  redirect(page(courseId, "conteudo", `&ok=${enc("Aula removida.")}`));
}

// ───────── Banco de questões ─────────

export async function saveQuestionAction(fd: FormData) {
  const courseId = String(fd.get("courseId"));
  const { draft } = await draftVersion(courseId, "avaliacao");
  const type = String(fd.get("type")) as "MULTIPLE_CHOICE" | "TRUE_FALSE" | "SITUATIONAL";
  const statement = str(fd, "statement");
  const options = type === "TRUE_FALSE" ? ["Verdadeiro", "Falso"] : [0, 1, 2, 3, 4].map((i) => str(fd, `opt${i}`)).filter((o): o is string => !!o);
  const correct = int(fd, "correct");
  const fail = (m: string) => redirect(page(courseId, "avaliacao", `&error=${enc(m)}`));
  if (!statement) fail("Informe o enunciado.");
  if (options.length < 2) fail("Informe ao menos duas alternativas.");
  if (correct === null || correct < 0 || correct >= options.length) fail("Indique a alternativa correta.");
  const count = await db.question.count({ where: { versionId: draft.id } });
  await db.question.create({
    data: {
      versionId: draft.id,
      type,
      statement: statement!,
      scenario: type === "SITUATIONAL" ? str(fd, "scenario") : null,
      explanation: str(fd, "explanation"),
      order: count + 1,
      options: { create: options.map((text, i) => ({ text, isCorrect: i === correct, order: i + 1 })) },
    },
  });
  redirect(page(courseId, "avaliacao", `&ok=${enc("Questão adicionada.")}`));
}

export async function toggleQuestionAction(fd: FormData) {
  const courseId = String(fd.get("courseId"));
  const { draft } = await draftVersion(courseId, "avaliacao");
  const q = await db.question.findFirst({ where: { id: String(fd.get("questionId")), versionId: draft.id } });
  if (q) {
    if (fd.get("op") === "delete") await db.question.delete({ where: { id: q.id } });
    else await db.question.update({ where: { id: q.id }, data: { active: !q.active } });
  }
  redirect(page(courseId, "avaliacao"));
}

// ───────── Ciclo de vida: publicar, versionar, duplicar, arquivar ─────────

export async function publishAction(fd: FormData) {
  const courseId = String(fd.get("courseId"));
  const { ctx, course, draft } = await draftVersion(courseId, "versoes");
  const v = await db.courseVersion.findUniqueOrThrow({
    where: { id: draft.id },
    include: { modules: { include: { lessons: true } }, questions: { where: { active: true }, include: { options: true } } },
  });
  const lessons = v.modules.flatMap((m) => m.lessons);
  const problems: string[] = [];
  if (!lessons.length) problems.push("o curso não tem aulas");
  if (lessons.some((l) => l.type !== "TEXT" && !l.assetId)) problems.push("há aulas de vídeo/PDF sem arquivo");
  if (lessons.some((l) => l.type === "TEXT" && !l.body)) problems.push("há aulas de texto sem conteúdo");
  if (v.requiresAssessment && !v.questions.length) problems.push("a avaliação está habilitada mas não há questões ativas");
  if (v.questions.some((q) => q.options.filter((o) => o.isCorrect).length !== 1)) problems.push("toda questão deve ter exatamente uma alternativa correta");
  if (v.questionsPerAttempt && v.questionsPerAttempt > v.questions.length) problems.push("questões por tentativa maior que o banco de questões");
  if (v.requiresPractical && !v.practicalRequirements) problems.push("descreva os requisitos da atividade prática");
  if (problems.length) redirect(page(courseId, "versoes", `&error=${enc(`Não foi possível publicar: ${problems.join("; ")}.`)}`));

  await db.$transaction(async (tx) => {
    await tx.courseVersion.updateMany({ where: { courseId, status: "PUBLISHED" }, data: { status: "ARCHIVED" } });
    await tx.courseVersion.update({ where: { id: v.id }, data: { status: "PUBLISHED", publishedAt: new Date() } });
    await tx.course.update({ where: { id: courseId }, data: { status: "PUBLISHED" } });
    await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "course_version.published", entity: "CourseVersion", entityId: v.id, data: { version: v.version } }, tx);
  });
  if (v.version > 1) {
    const affected = await db.enrollment.findMany({ where: { version: { courseId }, versionId: { not: v.id }, status: { in: ["COMPLETED", "IN_PROGRESS", "ASSIGNED"] } }, include: { member: true } });
    for (const e of affected) {
      await notify({ organizationId: ctx.orgId, userId: e.member.userId, type: "COURSE_UPDATED", title: `Curso atualizado: ${course.title} (v${v.version})`, body: v.changeNotes ?? undefined, link: `/app/cursos/${courseId}`, dedupeKey: `COURSE_UPDATED:${v.id}:${e.member.userId}` });
    }
  }
  redirect(page(courseId, "versoes", `&ok=${enc(`Versão ${v.version} publicada.`)}`));
}

async function cloneVersion(tx: Prisma.TransactionClient, sourceId: string, target: { courseId: string; version: number; createdById: string }) {
  const src = await tx.courseVersion.findUniqueOrThrow({ where: { id: sourceId }, include: { modules: { include: { lessons: true } }, questions: { include: { options: true } } } });
  const { id: _id, courseId: _c, version: _v, status: _s, publishedAt: _p, createdAt: _ca, createdById: _cb, modules, questions, ...fields } = src;
  return tx.courseVersion.create({
    data: {
      ...fields,
      courseId: target.courseId,
      version: target.version,
      status: "DRAFT",
      createdById: target.createdById,
      changeNotes: null,
      modules: {
        create: modules.map((m) => ({
          title: m.title,
          order: m.order,
          lessons: { create: m.lessons.map(({ id: _l, moduleId: _m, ...l }) => l) },
        })),
      },
      questions: {
        create: questions.map((q) => ({
          type: q.type, statement: q.statement, scenario: q.scenario, explanation: q.explanation, order: q.order, active: q.active,
          options: { create: q.options.map((o) => ({ text: o.text, isCorrect: o.isCorrect, order: o.order })) },
        })),
      },
    },
  });
}

export async function newVersionAction(fd: FormData) {
  const courseId = String(fd.get("courseId"));
  const { ctx, course } = await ctxCourse(courseId);
  const latest = course.versions[0];
  if (latest.status === "DRAFT") redirect(page(courseId, "versoes", `&error=${enc("Já existe uma versão em rascunho.")}`));
  const created = await db.$transaction((tx) => cloneVersion(tx, latest.id, { courseId, version: latest.version + 1, createdById: ctx.user.id }));
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "course_version.created", entity: "CourseVersion", entityId: created.id, data: { version: created.version } });
  redirect(page(courseId, "dados", `&ok=${enc(`Versão ${created.version} criada como rascunho. A versão publicada continua disponível até a nova publicação.`)}`));
}

export async function duplicateCourseAction(fd: FormData) {
  const courseId = String(fd.get("courseId"));
  const { ctx, course } = await ctxCourse(courseId);
  let code = `${course.code}-COPIA`;
  for (let i = 2; await db.course.findFirst({ where: { organizationId: ctx.orgId, code } }); i++) code = `${course.code}-COPIA${i}`;
  const copy = await db.$transaction(async (tx) => {
    const c = await tx.course.create({ data: { organizationId: ctx.orgId, code, title: `${course.title} (cópia)`, category: course.category, classification: course.classification } });
    await cloneVersion(tx, course.versions[0].id, { courseId: c.id, version: 1, createdById: ctx.user.id });
    return c;
  });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "course.duplicated", entity: "Course", entityId: copy.id, data: { from: course.code } });
  redirect(page(copy.id, "dados", `&ok=${enc("Curso duplicado como rascunho.")}`));
}

export async function setCourseStatusAction(fd: FormData) {
  const courseId = String(fd.get("courseId"));
  const { ctx, course } = await ctxCourse(courseId);
  const target = String(fd.get("status")) as "DRAFT" | "PUBLISHED" | "ARCHIVED";
  if (target === "PUBLISHED" && !course.versions.some((v) => v.status === "PUBLISHED")) redirect(page(courseId, "versoes", `&error=${enc("Publique uma versão primeiro.")}`));
  await db.course.update({ where: { id: courseId }, data: { status: target } });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: `course.status_${target.toLowerCase()}`, entity: "Course", entityId: courseId });
  const label = { DRAFT: "despublicado (oculto da biblioteca)", PUBLISHED: "republicado", ARCHIVED: "arquivado" }[target];
  redirect(page(courseId, "versoes", `&ok=${enc(`Curso ${label}. Matrículas existentes são preservadas.`)}`));
}
