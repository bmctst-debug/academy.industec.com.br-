import { ClipboardList } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { memberScope } from "@/lib/scope";
import { assignAction, assignFromMatrixAction, cancelEnrollmentAction, extraAttemptAction, recordPracticalAction } from "@/lib/actions/enrollments";
import { Badge, EmptyState, Flash, PageHeader, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { ENROLLMENT_STATUS } from "@/lib/labels";
import { fmtDate } from "@/lib/domain/format";

export const metadata = { title: "Turmas e atribuições" };

export default async function Page({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; curso?: string; status?: string; funcao?: string; contrato?: string }> }) {
  const ctx = await requireOrg("enrollments.assign");
  const sp = await searchParams;
  const scope = memberScope(ctx);
  const [courses, members, functions, contracts] = await Promise.all([
    db.course.findMany({ where: { organizationId: ctx.orgId, status: "PUBLISHED" }, orderBy: { code: "asc" } }),
    db.member.findMany({
      where: { ...scope, active: true, ...(sp.funcao && { jobFunctionId: sp.funcao }), ...(sp.contrato && { contractId: sp.contrato }) },
      include: { user: { select: { name: true } }, jobFunction: true, contract: true },
      orderBy: { user: { name: "asc" } },
    }),
    db.jobFunction.findMany({ where: { organizationId: ctx.orgId }, orderBy: { name: "asc" } }),
    db.contract.findMany({ where: { organizationId: ctx.orgId }, orderBy: { code: "asc" } }),
  ]);
  const where: Prisma.EnrollmentWhereInput = {
    member: scope,
    ...(sp.curso && { version: { courseId: sp.curso } }),
    status: sp.status ? (sp.status as "ASSIGNED") : { in: ["ASSIGNED", "IN_PROGRESS", "AWAITING_PRACTICAL", "FAILED"] },
  };
  const enrollments = await db.enrollment.findMany({
    where,
    include: { member: { include: { user: { select: { name: true } } } }, version: { include: { course: true } }, attempts: { select: { scorePercent: true, submittedAt: true } } },
    orderBy: [{ status: "asc" }, { createdAt: "desc" }],
    take: 300,
  });
  const today = new Date().toISOString().slice(0, 10);

  return (
    <>
      <Flash ok={sp.ok} error={sp.error} />
      <PageHeader title="Turmas e atribuições" subtitle="Atribua treinamentos, acompanhe participantes, registre atividades práticas e libere novas tentativas." />
      <div className="mb-6 grid gap-6 lg:grid-cols-3">
        <form action={assignAction} className="card space-y-4 p-5 lg:col-span-2">
          <h2 className="font-semibold">Atribuir treinamento</h2>
          <div className="grid gap-3 md:grid-cols-2">
            <div><label className="label" htmlFor="courseId">Curso</label><select id="courseId" name="courseId" className="input" required><option value="">Selecione…</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.title}</option>)}</select></div>
            <div><label className="label" htmlFor="dueDate">Prazo para conclusão</label><input id="dueDate" name="dueDate" type="date" min={today} className="input" /></div>
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between"><span className="label">Colaboradores ({members.length})</span></div>
            <div className="max-h-64 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2">
              {members.map((m) => (
                <label key={m.id} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-slate-50">
                  <input type="checkbox" name="memberIds" value={m.id} className="h-4 w-4 accent-[#003B73]" />
                  <span className="flex-1">{m.user.name}</span>
                  <span className="text-xs text-slate-400">{m.jobFunction?.name ?? "—"} · {m.contract?.code ?? "—"}</span>
                </label>
              ))}
              {!members.length && <p className="p-2 text-sm text-slate-400">Nenhum colaborador no filtro.</p>}
            </div>
          </div>
          <SubmitButton>Atribuir</SubmitButton>
        </form>
        <div className="space-y-6">
          <form className="card space-y-3 p-5">
            <h2 className="font-semibold">Filtrar colaboradores</h2>
            <select name="funcao" defaultValue={sp.funcao ?? ""} className="input" aria-label="Função"><option value="">Todas as funções</option>{functions.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
            <select name="contrato" defaultValue={sp.contrato ?? ""} className="input" aria-label="Contrato"><option value="">Todos os contratos</option>{contracts.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}</select>
            <button className="btn-ghost btn-sm w-full">Aplicar</button>
          </form>
          <form action={assignFromMatrixAction} className="card space-y-3 border-l-4 border-l-leaf-500 p-5">
            <h2 className="font-semibold">Atribuir pela matriz</h2>
            <p className="text-sm text-slate-500">Cria matrículas para todos os requisitos obrigatórios pendentes, vencidos ou a vencer.</p>
            <input name="dueDate" type="date" min={today} className="input" aria-label="Prazo" />
            <SubmitButton className="btn-accent btn-sm w-full" confirm="Criar matrículas para todas as lacunas obrigatórias da matriz?">Atribuir lacunas da matriz</SubmitButton>
          </form>
        </div>
      </div>

      <form className="mb-3 flex flex-wrap gap-2">
        <select name="curso" defaultValue={sp.curso ?? ""} className="input w-auto" aria-label="Curso"><option value="">Todos os cursos</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}</select>
        <select name="status" defaultValue={sp.status ?? ""} className="input w-auto" aria-label="Status"><option value="">Em aberto</option>{Object.entries(ENROLLMENT_STATUS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</select>
        <button className="btn-primary btn-sm">Filtrar</button>
      </form>
      {enrollments.length === 0 ? <EmptyState icon={ClipboardList} title="Nenhuma matrícula no filtro" /> : (
        <TableWrap>
          <table className="table">
            <thead><tr><th>Colaborador</th><th>Curso</th><th>Situação</th><th>Prazo</th><th>Avaliação</th><th>Ações</th></tr></thead>
            <tbody>
              {enrollments.map((e) => {
                const st = ENROLLMENT_STATUS[e.status];
                const sub = e.attempts.filter((a) => a.submittedAt);
                const overdue = e.dueDate && e.dueDate < new Date() && e.status !== "COMPLETED";
                return (
                  <tr key={e.id}>
                    <td className="font-medium text-navy-700">{e.member.user.name}</td>
                    <td className="text-xs">{e.version.course.code} · v{e.version.version}<br /><span className="text-slate-400">{e.version.course.title}</span></td>
                    <td><Badge tone={st.tone}>{st.label}</Badge></td>
                    <td className={`text-xs ${overdue ? "font-semibold text-danger" : ""}`}>{fmtDate(e.dueDate)}</td>
                    <td className="text-xs">{sub.length ? `${sub.length} tent. · máx ${Math.max(...sub.map((a) => Number(a.scorePercent)))}%` : "—"}</td>
                    <td className="min-w-[220px]">
                      <div className="flex flex-wrap gap-1">
                        {e.status === "FAILED" && <form action={extraAttemptAction}><input type="hidden" name="enrollmentId" value={e.id} /><SubmitButton className="btn-ghost btn-sm">Liberar tentativa</SubmitButton></form>}
                        <form action={cancelEnrollmentAction}><input type="hidden" name="enrollmentId" value={e.id} /><SubmitButton className="btn-danger btn-sm" confirm="Cancelar esta matrícula?">Cancelar</SubmitButton></form>
                      </div>
                      {e.status === "AWAITING_PRACTICAL" && ctx.can("practical.record") && (
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs font-semibold text-navy-600">Registrar prática</summary>
                          <form action={recordPracticalAction} className="mt-2 space-y-2">
                            <input type="hidden" name="enrollmentId" value={e.id} />
                            <input name="performedAt" type="date" max={today} className="input" required aria-label="Data da prática" />
                            <input name="location" className="input" placeholder="Local" aria-label="Local" />
                            <select name="result" className="input" aria-label="Resultado"><option value="APTO">Apto</option><option value="INAPTO">Inapto</option></select>
                            <textarea name="notes" className="input" placeholder="Observações / evidências" aria-label="Observações" />
                            <SubmitButton className="btn-accent btn-sm">Salvar prática</SubmitButton>
                          </form>
                        </details>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableWrap>
      )}
    </>
  );
}
