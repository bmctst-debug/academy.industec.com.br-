import { describe, expect, it } from "vitest";
import { applyHeartbeat, evaluateCompletion, isLessonSatisfied, type ProgressState } from "@/lib/domain/progress";
import { attemptsRemaining, buildLayout, grade } from "@/lib/domain/assessment";
import { complianceRate, effectiveExpiry, requirementStatus } from "@/lib/domain/matrix";
import { addMonths, isValidCpf, maskCpfLast4, maskPublicName } from "@/lib/domain/format";
import { can, ROLE_PERMISSIONS } from "@/lib/rbac";
import { renderMarkdown } from "@/lib/markdown";

const t0 = new Date("2026-01-01T10:00:00Z");
const at = (s: number) => new Date(t0.getTime() + s * 1000);
const fresh = (): ProgressState => ({ secondsSpent: 0, lastPosition: 0, maxPosition: 0, lastBeatAt: t0, completedAt: null });
const video = { type: "VIDEO" as const, durationSeconds: 100, minSeconds: 0 };

describe("progresso de aulas", () => {
  it("não permite pular o vídeo para o fim", () => {
    const p = applyHeartbeat(fresh(), video, { position: 100, now: at(5) });
    expect(p.maxPosition).toBeLessThanOrEqual(12);
    expect(p.completedAt).toBeNull();
  });
  it("conclui vídeo assistido até 90%", () => {
    let p = fresh();
    for (let s = 15; s <= 90; s += 15) p = applyHeartbeat(p, video, { position: s, now: at(s) });
    expect(p.maxPosition).toBe(90);
    expect(p.completedAt).not.toBeNull();
  });
  it("limita o tempo contabilizado por batida (aba aberta não conta tempo infinito)", () => {
    const p = applyHeartbeat(fresh(), { type: "TEXT", durationSeconds: null, minSeconds: 60 }, { position: 0, now: at(3600) });
    expect(p.secondsSpent).toBe(30);
    expect(p.completedAt).toBeNull();
  });
  it("texto exige tempo mínimo", () => {
    expect(isLessonSatisfied({ secondsSpent: 59, maxPosition: 0 }, { type: "TEXT", durationSeconds: null, minSeconds: 60 })).toBe(false);
    expect(isLessonSatisfied({ secondsSpent: 60, maxPosition: 0 }, { type: "TEXT", durationSeconds: null, minSeconds: 60 })).toBe(true);
  });
  it("vídeo sem duração nunca conclui", () => {
    expect(isLessonSatisfied({ secondsSpent: 999, maxPosition: 999 }, { type: "VIDEO", durationSeconds: null, minSeconds: 0 })).toBe(false);
  });
});

describe("conclusão do curso", () => {
  const base = { lessonsTotal: 3, lessonsCompleted: 3, requiresAssessment: true, hasQuestions: true, passedAssessment: true, requiresPractical: false, practicalApproved: false };
  it("conclui com aulas + aprovação", () => expect(evaluateCompletion(base)).toBe("COMPLETED"));
  it("não conclui só por abrir aulas", () => expect(evaluateCompletion({ ...base, lessonsCompleted: 2 })).toBe("IN_PROGRESS"));
  it("não conclui sem aprovação", () => expect(evaluateCompletion({ ...base, passedAssessment: false })).toBe("IN_PROGRESS"));
  it("avaliação exigida sem questões bloqueia conclusão", () => expect(evaluateCompletion({ ...base, hasQuestions: false, passedAssessment: false })).toBe("IN_PROGRESS"));
  it("aguarda prática quando exigida", () => expect(evaluateCompletion({ ...base, requiresPractical: true })).toBe("AWAITING_PRACTICAL"));
  it("conclui após prática apta", () => expect(evaluateCompletion({ ...base, requiresPractical: true, practicalApproved: true })).toBe("COMPLETED"));
});

describe("avaliações", () => {
  const qs = ["a", "b", "c", "d"].map((id) => ({ id, options: [{ id: `${id}1`, isCorrect: true }, { id: `${id}2`, isCorrect: false }, { id: `${id}3`, isCorrect: false }] }));
  const correct = Object.fromEntries(qs.map((q) => [q.id, [`${q.id}1`]]));
  it("sorteia subconjunto de questões", () => {
    const layout = buildLayout(qs, { questionsPerAttempt: 2, shuffleQuestions: true, shuffleOptions: true }, () => 0.3);
    expect(layout).toHaveLength(2);
    for (const item of layout) expect(item.optionIds.sort()).toEqual(qs.find((q) => q.id === item.questionId)!.options.map((o) => o.id).sort());
  });
  it("corrige e aplica nota mínima de 70%", () => {
    const layout = buildLayout(qs, { questionsPerAttempt: null, shuffleQuestions: false, shuffleOptions: false });
    const r = grade(layout, { a: "a1", b: "b1", c: "c1", d: "d2" }, correct, 70);
    expect(r.scorePercent).toBe(75);
    expect(r.passed).toBe(true);
    expect(grade(layout, { a: "a1", b: "b1", c: "c2", d: "d2" }, correct, 70).passed).toBe(false);
  });
  it("ignora respostas forjadas (opção de outra questão / questão fora da prova)", () => {
    const layout = buildLayout(qs, { questionsPerAttempt: 2, shuffleQuestions: false, shuffleOptions: false });
    const r = grade(layout, { a: "b1", b: "b1", c: "c1", d: "d1" }, correct, 70);
    expect(r.total).toBe(2);
    expect(r.correct).toBe(1);
  });
  it("prova sem questões nunca aprova", () => expect(grade([], {}, {}, 0).passed).toBe(false));
  it("controla tentativas", () => {
    expect(attemptsRemaining(3, 0, 3)).toBe(0);
    expect(attemptsRemaining(3, 1, 3)).toBe(1);
  });
});

describe("matriz de capacitação", () => {
  const now = new Date("2026-06-01T00:00:00Z");
  it("pendente sem certificado", () => expect(requirementStatus([], 12, false, now).status).toBe("PENDENTE"));
  it("em andamento com matrícula aberta", () => expect(requirementStatus([], 12, true, now).status).toBe("EM_ANDAMENTO"));
  it("vencimento usa a data mais restritiva", () => {
    const exp = effectiveExpiry({ completedAt: new Date("2026-01-01"), validUntil: new Date("2027-01-01"), status: "VALID" }, 3);
    expect(exp?.toISOString().slice(0, 10)).toBe("2026-04-01");
  });
  it("vencido / a vencer / conforme", () => {
    const c = (iso: string) => [{ completedAt: new Date(iso), validUntil: null, status: "VALID" as const }];
    expect(requirementStatus(c("2025-01-01"), 12, false, now).status).toBe("VENCIDO");
    expect(requirementStatus(c("2025-06-20"), 12, false, now).status).toBe("A_VENCER");
    expect(requirementStatus(c("2026-05-01"), 12, false, now).status).toBe("CONFORME");
    expect(requirementStatus(c("2020-01-01"), null, false, now).status).toBe("CONFORME");
  });
  it("certificado cancelado não conta", () => {
    expect(requirementStatus([{ completedAt: new Date("2026-05-01"), validUntil: null, status: "CANCELLED" }], null, false, now).status).toBe("PENDENTE");
  });
  it("taxa de conformidade", () => {
    expect(complianceRate(["CONFORME", "A_VENCER", "VENCIDO", "PENDENTE"])).toBe(50);
    expect(complianceRate([])).toBeNull();
  });
});

describe("LGPD e formatação", () => {
  it("mascara nome na validação pública", () => {
    expect(maskPublicName("Maria Aparecida da Silva")).toBe("Maria A. da S.");
    expect(maskPublicName("Eduardo Lima Santos (demo)")).toBe("Eduardo L. S. (demo)");
    expect(maskPublicName("João d'Ávila")).toBe("João D.");
  });
  it("mascara CPF", () => expect(maskCpfLast4("4725")).toBe("***.***.*47-25"));
  it("valida CPF", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("111.111.111-11")).toBe(false);
    expect(isValidCpf("529.982.247-24")).toBe(false);
  });
  it("soma meses respeitando fim de mês", () => expect(addMonths(new Date(2026, 0, 31), 1).getDate()).toBe(28));
  it("markdown escapa HTML (sem XSS)", () => {
    const html = renderMarkdown('## Título\n<script>alert(1)</script> **ok**\n- <img src=x onerror=alert(1)>');
    expect(html).not.toContain("<script>");
    expect(html).not.toContain("<img");
    expect(html).toContain("<strong>ok</strong>");
  });
});

describe("RBAC", () => {
  it("colaborador apenas aprende", () => expect(ROLE_PERMISSIONS.EMPLOYEE).toEqual(["learn"]));
  it("auditor é somente leitura", () => {
    for (const p of ["users.manage", "courses.manage", "certificates.manage", "matrix.manage", "enrollments.assign"] as const) expect(can("AUDITOR", false, p)).toBe(false);
    expect(can("AUDITOR", false, "audit.view")).toBe(true);
  });
  it("somente superadmin gerencia empresas", () => {
    expect(can("SSMA_ADMIN", false, "org.manage")).toBe(false);
    expect(can(null, true, "org.manage")).toBe(true);
  });
  it("gestor não altera certificados", () => expect(can("MANAGER", false, "certificates.manage")).toBe(false));
});
