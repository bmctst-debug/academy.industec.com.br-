import { z } from "zod";
import { db } from "@/lib/db";
import { orgOrNull } from "@/lib/auth";
import { json, sameOrigin } from "@/lib/http";
import { applyHeartbeat } from "@/lib/domain/progress";
import { recomputeEnrollment } from "@/lib/services/learning";

const Body = z.object({
  enrollmentId: z.string().min(1),
  lessonId: z.string().min(1),
  position: z.number().min(0).max(24 * 3600).default(0),
  duration: z.number().min(0).max(24 * 3600).optional(),
});

/** Heartbeat de estudo: chamado periodicamente pelo player (a cada ~15 s). */
export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "origem inválida" }, 403);
  const ctx = await orgOrNull("learn");
  if (!ctx?.member) return json({ error: "não autenticado" }, 401);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "dados inválidos" }, 400);
  const { enrollmentId, lessonId, position, duration } = parsed.data;

  const enrollment = await db.enrollment.findFirst({ where: { id: enrollmentId, memberId: ctx.member.id, status: { in: ["ASSIGNED", "IN_PROGRESS"] } } });
  if (!enrollment) return json({ error: "matrícula não encontrada" }, 404);
  let lesson = await db.lesson.findFirst({ where: { id: lessonId, module: { versionId: enrollment.versionId } } });
  if (!lesson) return json({ error: "aula não encontrada" }, 404);

  // Vídeo sem duração cadastrada: registra a duração informada pelo player na 1ª reprodução
  if (lesson.type === "VIDEO" && !lesson.durationSeconds && duration && duration > 1) {
    lesson = await db.lesson.update({ where: { id: lesson.id }, data: { durationSeconds: Math.round(duration) } });
  }

  const now = new Date();
  const existing = await db.lessonProgress.findUnique({ where: { enrollmentId_lessonId: { enrollmentId, lessonId } } });
  if (!existing) {
    await db.lessonProgress.create({ data: { enrollmentId, lessonId, lastBeatAt: now, startedAt: now, lastPosition: lesson.type === "VIDEO" ? 0 : 0 } });
    if (enrollment.status === "ASSIGNED") await db.enrollment.update({ where: { id: enrollmentId }, data: { status: "IN_PROGRESS", startedAt: enrollment.startedAt ?? now } });
    return json({ secondsSpent: 0, maxPosition: 0, completed: false });
  }
  const next = applyHeartbeat(existing, lesson, { position, now });
  await db.lessonProgress.update({
    where: { id: existing.id },
    data: { secondsSpent: next.secondsSpent, lastPosition: next.lastPosition, maxPosition: next.maxPosition, lastBeatAt: next.lastBeatAt, completedAt: next.completedAt },
  });
  // Vídeo é concluído automaticamente ao atingir 90% assistido
  if (!existing.completedAt && next.completedAt && lesson.type === "VIDEO") await recomputeEnrollment(enrollmentId, ctx.user.id);
  return json({ secondsSpent: next.secondsSpent, maxPosition: next.maxPosition, completed: !!next.completedAt, canComplete: lesson.type !== "VIDEO" && next.secondsSpent >= lesson.minSeconds });
}
