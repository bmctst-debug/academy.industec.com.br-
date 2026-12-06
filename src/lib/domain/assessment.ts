/** Montagem e correção de provas — funções puras e determinísticas (dado um RNG). */

export type QuestionDef = { id: string; options: { id: string; isCorrect: boolean }[] };
export type LayoutItem = { questionId: string; optionIds: string[] };
export type AssessmentConfig = { questionsPerAttempt: number | null; shuffleQuestions: boolean; shuffleOptions: boolean };

export function shuffle<T>(arr: T[], rng: () => number = Math.random): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

export function buildLayout(questions: QuestionDef[], cfg: AssessmentConfig, rng: () => number = Math.random): LayoutItem[] {
  let qs = cfg.shuffleQuestions ? shuffle(questions, rng) : [...questions];
  if (cfg.questionsPerAttempt && cfg.questionsPerAttempt > 0) qs = qs.slice(0, cfg.questionsPerAttempt);
  return qs.map((q) => ({
    questionId: q.id,
    optionIds: (cfg.shuffleOptions ? shuffle(q.options, rng) : q.options).map((o) => o.id),
  }));
}

export type GradeResult = {
  total: number;
  correct: number;
  scorePercent: number;
  passed: boolean;
  perQuestion: { questionId: string; optionId: string | null; correct: boolean }[];
};

/**
 * Corrige a tentativa. Respostas fora do layout sorteado (ou de opção que não pertence à
 * questão) são ignoradas — impede manipulação do formulário.
 */
export function grade(layout: LayoutItem[], answers: Record<string, string | undefined>, correctByQuestion: Record<string, string[]>, passingScore: number): GradeResult {
  const perQuestion = layout.map((item) => {
    const chosen = answers[item.questionId];
    const optionId = chosen && item.optionIds.includes(chosen) ? chosen : null;
    const correctSet = correctByQuestion[item.questionId] ?? [];
    return { questionId: item.questionId, optionId, correct: optionId !== null && correctSet.includes(optionId) };
  });
  const total = layout.length;
  const correct = perQuestion.filter((p) => p.correct).length;
  const scorePercent = total === 0 ? 0 : Math.round((correct / total) * 10000) / 100;
  return { total, correct, scorePercent, passed: total > 0 && scorePercent >= passingScore, perQuestion };
}

export const DEADLINE_GRACE_MS = 60_000;

export function attemptsRemaining(maxAttempts: number, extraAttempts: number, used: number) {
  return Math.max(0, maxAttempts + extraAttempts - used);
}
