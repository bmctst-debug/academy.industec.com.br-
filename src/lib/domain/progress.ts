/**
 * Regras de progresso — o curso NÃO é considerado concluído só porque a página foi aberta.
 * O tempo é contado pelo relógio do servidor entre heartbeats (máx. HEARTBEAT_CAP_S por batida),
 * e o avanço no vídeo é limitado ao que poderia ter sido assistido nesse intervalo.
 */
export const HEARTBEAT_CAP_S = 30;
export const VIDEO_COMPLETION_RATIO = 0.9;
export const MAX_PLAYBACK_RATE = 2;

export type ProgressState = {
  secondsSpent: number;
  lastPosition: number;
  maxPosition: number;
  lastBeatAt: Date;
  completedAt: Date | null;
};

export type LessonRule = { type: "VIDEO" | "PDF" | "TEXT"; durationSeconds: number | null; minSeconds: number };

export function applyHeartbeat(prev: ProgressState, lesson: LessonRule, beat: { position: number; now: Date }): ProgressState {
  const elapsed = Math.max(0, Math.min(HEARTBEAT_CAP_S, (beat.now.getTime() - prev.lastBeatAt.getTime()) / 1000));
  const next: ProgressState = { ...prev, secondsSpent: prev.secondsSpent + Math.round(elapsed), lastBeatAt: beat.now };
  if (lesson.type === "VIDEO") {
    const duration = lesson.durationSeconds ?? Infinity;
    const pos = Math.max(0, Math.min(beat.position, duration));
    next.lastPosition = Math.floor(pos);
    // Não permite "pular" para o fim: o máximo assistido só avança no ritmo possível de reprodução
    const reachable = prev.maxPosition + elapsed * MAX_PLAYBACK_RATE + 2;
    next.maxPosition = Math.floor(Math.max(prev.maxPosition, Math.min(pos, reachable)));
  }
  if (!next.completedAt && isLessonSatisfied(next, lesson)) next.completedAt = beat.now;
  return next;
}

/** Vídeo: ≥ 90% assistido. PDF/Texto: tempo mínimo de estudo cumprido (+ confirmação explícita do aluno). */
export function isLessonSatisfied(p: Pick<ProgressState, "secondsSpent" | "maxPosition">, lesson: LessonRule): boolean {
  if (lesson.type === "VIDEO") {
    if (!lesson.durationSeconds) return false;
    return p.maxPosition >= Math.floor(lesson.durationSeconds * VIDEO_COMPLETION_RATIO);
  }
  return p.secondsSpent >= lesson.minSeconds;
}

export type CompletionInput = {
  lessonsTotal: number;
  lessonsCompleted: number;
  requiresAssessment: boolean;
  hasQuestions: boolean;
  passedAssessment: boolean;
  requiresPractical: boolean;
  practicalApproved: boolean;
};

export type CompletionOutcome = "IN_PROGRESS" | "AWAITING_PRACTICAL" | "COMPLETED";

export function evaluateCompletion(i: CompletionInput): CompletionOutcome {
  const theoryDone = i.lessonsCompleted >= i.lessonsTotal && (!i.requiresAssessment || (i.hasQuestions && i.passedAssessment));
  if (!theoryDone) return "IN_PROGRESS";
  if (i.requiresPractical && !i.practicalApproved) return "AWAITING_PRACTICAL";
  return "COMPLETED";
}
