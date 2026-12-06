import Link from "next/link";
import { notFound } from "next/navigation";
import { CheckCircle2, XCircle } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { startAttemptAction, submitAttemptAction } from "@/lib/actions/learning";
import { attemptsRemaining, type LayoutItem } from "@/lib/domain/assessment";
import { BackLink, Badge, Flash, Notice, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ExamTimer } from "@/components/exam-timer";
import { fmtDateTime } from "@/lib/domain/format";

export const metadata = { title: "Avaliação" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ tentativa?: string; resultado?: string; error?: string }> }) {
  const ctx = await requireOrg("learn");
  const { id } = await params;
  const sp = await searchParams;
  const e = await db.enrollment.findFirst({
    where: { id, memberId: ctx.member?.id ?? "__none__" },
    include: { version: { include: { course: true, _count: { select: { questions: { where: { active: true } } } } } }, attempts: { orderBy: { number: "asc" } } },
  });
  if (!e) notFound();
  const v = e.version;
  const back = <BackLink href={`/app/aprender/${e.id}?fim=1`}>Voltar ao curso</BackLink>;
  const header = <PageHeader eyebrow={`${v.course.code} · Avaliação final`} title={v.course.title} />;

  // ── Prova em andamento ──
  const attempt = sp.tentativa ? e.attempts.find((a) => a.id === sp.tentativa && !a.submittedAt) : undefined;
  if (attempt) {
    const layout = attempt.layout as unknown as LayoutItem[];
    const questions = await db.question.findMany({ where: { id: { in: layout.map((l) => l.questionId) } }, include: { options: { select: { id: true, text: true } } } });
    const qMap = new Map(questions.map((q) => [q.id, q]));
    return (
      <>
        {back}
        {header}
        {attempt.deadline && <ExamTimer deadline={attempt.deadline.toISOString()} formId="exam" />}
        <form id="exam" action={submitAttemptAction} className="mt-4 space-y-5">
          <input type="hidden" name="attemptId" value={attempt.id} />
          {layout.map((item, i) => {
            const q = qMap.get(item.questionId)!;
            const opts = new Map(q.options.map((o) => [o.id, o]));
            return (
              <fieldset key={q.id} className="card p-5 md:p-6">
                <legend className="sr-only">Questão {i + 1}</legend>
                <p className="text-xs font-bold uppercase tracking-wide text-leaf-600">Questão {i + 1} de {layout.length}{q.type === "SITUATIONAL" && " · situacional"}</p>
                {q.scenario && <p className="mt-2 rounded-lg bg-navy-50 p-3 text-sm text-navy-700">{q.scenario}</p>}
                <p className="mt-2 font-semibold text-navy-700">{q.statement}</p>
                <div className="mt-3 space-y-2">
                  {item.optionIds.map((oid) => (
                    <label key={oid} className="flex cursor-pointer items-start gap-3 rounded-xl border border-slate-200 p-3 text-sm transition hover:border-navy-300 has-[:checked]:border-navy-500 has-[:checked]:bg-navy-50">
                      <input type="radio" name={`q_${q.id}`} value={oid} className="mt-0.5 h-4 w-4 accent-[#003B73]" />
                      <span>{opts.get(oid)?.text}</span>
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}
          <div className="flex justify-end"><SubmitButton className="btn-accent" confirm="Enviar respostas? Não será possível alterá-las.">Enviar respostas</SubmitButton></div>
        </form>
      </>
    );
  }

  // ── Resultado ──
  const result = sp.resultado ? e.attempts.find((a) => a.id === sp.resultado && a.submittedAt) : undefined;
  let feedback: React.ReactNode = null;
  if (result) {
    const answers = await db.attemptAnswer.findMany({ where: { attemptId: result.id }, include: { question: { select: { statement: true, explanation: true } } } });
    const order = (result.layout as unknown as LayoutItem[]).map((l) => l.questionId);
    answers.sort((a, b) => order.indexOf(a.questionId) - order.indexOf(b.questionId));
    feedback = (
      <div className="mb-6">
        <div className={`card mb-4 flex items-center gap-4 p-6 ${result.passed ? "border-l-4 border-l-leaf-500" : "border-l-4 border-l-danger"}`}>
          {result.passed ? <CheckCircle2 className="h-10 w-10 text-leaf-600" /> : <XCircle className="h-10 w-10 text-danger" />}
          <div>
            <p className="text-xl font-bold">{result.passed ? "Aprovado!" : "Nota mínima não atingida"}</p>
            <p className="text-sm text-slate-500">Sua nota: <strong>{Number(result.scorePercent).toLocaleString("pt-BR")}%</strong> · mínimo {v.passingScore}%</p>
          </div>
          {result.passed && <Link href="/app/certificados" className="btn-accent ml-auto">Ver certificado</Link>}
        </div>
        <h2 className="mb-2 font-semibold">Feedback de aprendizagem</h2>
        <ol className="space-y-2">
          {answers.map((a, i) => (
            <li key={a.id} className="card flex gap-3 p-4 text-sm">
              {a.correct ? <CheckCircle2 className="h-5 w-5 shrink-0 text-leaf-600" /> : <XCircle className="h-5 w-5 shrink-0 text-danger" />}
              <div><p className="font-medium text-navy-700">{i + 1}. {a.question.statement}</p>{a.question.explanation && <p className="mt-1 text-slate-500">{a.question.explanation}</p>}</div>
            </li>
          ))}
        </ol>
      </div>
    );
  }

  const remaining = attemptsRemaining(v.maxAttempts, e.extraAttempts, e.attempts.length);
  const passed = e.attempts.some((a) => a.passed);
  return (
    <>
      {back}
      {header}
      <Flash error={sp.error} />
      {feedback}
      {!passed && !result && (
        <div className="card p-6">
          <h2 className="font-semibold">Instruções</h2>
          <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-600">
            <li>Nota mínima para aprovação: <strong>{v.passingScore}%</strong>.</li>
            <li>Tentativas disponíveis: <strong>{remaining}</strong> de {v.maxAttempts + e.extraAttempts}.</li>
            <li>{v.timeLimitMinutes ? <>Tempo de prova: <strong>{v.timeLimitMinutes} minutos</strong> — ao final, as respostas são enviadas automaticamente.</> : "Sem limite de tempo."}</li>
            <li>Questões e alternativas são sorteadas a cada tentativa.</li>
          </ul>
          {e.status === "IN_PROGRESS" && remaining > 0 && (
            <form action={startAttemptAction} className="mt-5">
              <input type="hidden" name="enrollmentId" value={e.id} />
              <SubmitButton className="btn-accent">{e.attempts.length ? "Iniciar nova tentativa" : "Iniciar avaliação"}</SubmitButton>
            </form>
          )}
        </div>
      )}
      {!passed && result && remaining > 0 && e.status === "IN_PROGRESS" && (
        <form action={startAttemptAction}><input type="hidden" name="enrollmentId" value={e.id} /><SubmitButton className="btn-primary">Nova tentativa ({remaining} restante{remaining > 1 ? "s" : ""})</SubmitButton></form>
      )}
      {e.status === "FAILED" && <Notice tone="warn">Tentativas esgotadas. Procure o instrutor para orientação e eventual liberação de nova tentativa.</Notice>}
      {e.attempts.filter((a) => a.submittedAt).length > 0 && (
        <div className="card mt-6 overflow-x-auto">
          <table className="table">
            <thead><tr><th>Tentativa</th><th>Enviada em</th><th>Nota</th><th>Resultado</th></tr></thead>
            <tbody>
              {e.attempts.filter((a) => a.submittedAt).map((a) => (
                <tr key={a.id}><td>#{a.number}</td><td>{fmtDateTime(a.submittedAt)}</td><td>{Number(a.scorePercent).toLocaleString("pt-BR")}%</td><td><Badge tone={a.passed ? "green" : "red"}>{a.passed ? "Aprovado" : "Reprovado"}</Badge></td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
