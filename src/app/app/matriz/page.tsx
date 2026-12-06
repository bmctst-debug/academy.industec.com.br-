import Link from "next/link";
import { ShieldCheck, Trash2 } from "lucide-react";
import { clsx } from "clsx";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { memberScope } from "@/lib/scope";
import { computeMatrix } from "@/lib/services/matrix";
import { deleteRequirementAction, saveRequirementAction } from "@/lib/actions/admin";
import { EmptyState, Flash, Notice, PageHeader, StatCard, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { MATRIX_LABEL, type MatrixStatus } from "@/lib/domain/matrix";
import { fmtDate } from "@/lib/domain/format";
import { CheckCircle2, AlertTriangle, XCircle, Clock } from "lucide-react";

export const metadata = { title: "Matriz de capacitação" };

const CELL: Record<MatrixStatus, string> = {
  CONFORME: "bg-leaf-500 text-white",
  A_VENCER: "bg-amber-400 text-amber-950",
  VENCIDO: "bg-danger text-white",
  EM_ANDAMENTO: "bg-navy-300 text-white",
  PENDENTE: "bg-slate-200 text-slate-600",
};
const SHORT: Record<MatrixStatus, string> = { CONFORME: "OK", A_VENCER: "A vencer", VENCIDO: "Vencido", EM_ANDAMENTO: "Em curso", PENDENTE: "Pendente" };

export default async function Page({ searchParams }: { searchParams: Promise<{ aba?: string; ok?: string; error?: string; contrato?: string; funcao?: string; status?: string }> }) {
  const ctx = await requireOrg("matrix.view");
  const sp = await searchParams;
  const tab = sp.aba === "requisitos" ? "requisitos" : "situacao";
  const scope = { ...memberScope(ctx), ...(sp.contrato && { contractId: sp.contrato }), ...(sp.funcao && { jobFunctionId: sp.funcao }) };
  const [matrix, functions, contracts, courses, requirements] = await Promise.all([
    computeMatrix(ctx.orgId, scope),
    db.jobFunction.findMany({ where: { organizationId: ctx.orgId }, orderBy: { name: "asc" } }),
    db.contract.findMany({ where: { organizationId: ctx.orgId }, orderBy: { code: "asc" } }),
    db.course.findMany({ where: { organizationId: ctx.orgId, status: { not: "ARCHIVED" } }, orderBy: { code: "asc" } }),
    db.trainingRequirement.findMany({ where: { organizationId: ctx.orgId }, include: { jobFunction: true, course: true, contract: true }, orderBy: [{ jobFunction: { name: "asc" } }, { course: { code: "asc" } }] }),
  ]);
  const cells = sp.status ? matrix.cells.filter((c) => c.status === sp.status) : matrix.cells;
  const courseCols = [...new Map(matrix.cells.map((c) => [c.courseId, { id: c.courseId, code: c.courseCode, title: c.courseTitle }])).values()].sort((a, b) => a.code.localeCompare(b.code));
  const people = [...new Map(cells.map((c) => [c.memberId, c])).values()];
  const cellMap = new Map(matrix.cells.map((c) => [`${c.memberId}:${c.courseId}`, c]));
  const count = (s: MatrixStatus) => matrix.cells.filter((c) => c.mandatory && c.status === s).length;

  return (
    <>
      <Flash ok={sp.ok} error={sp.error} />
      <PageHeader title="Matriz de capacitação" subtitle="Requisitos de treinamento por função e contrato, com situação calculada a partir dos certificados válidos." actions={ctx.can("reports.export") && <a href={`/api/reports/matriz?formato=xlsx${sp.contrato ? `&contrato=${sp.contrato}` : ""}${sp.funcao ? `&funcao=${sp.funcao}` : ""}`} className="btn-ghost btn-sm">Exportar Excel</a>} />
      <nav className="mb-6 flex gap-1 rounded-xl bg-white p-1 shadow-card">
        <Link href="?aba=situacao" className={`rounded-lg px-4 py-2 text-sm font-semibold no-underline ${tab === "situacao" ? "bg-navy-500 text-white" : "text-slate-600"}`}>Situação</Link>
        <Link href="?aba=requisitos" className={`rounded-lg px-4 py-2 text-sm font-semibold no-underline ${tab === "requisitos" ? "bg-navy-500 text-white" : "text-slate-600"}`}>Requisitos ({requirements.length})</Link>
      </nav>

      {tab === "situacao" && (
        <>
          <div className="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
            <StatCard icon={ShieldCheck} tone="leaf" label="Conformidade" value={matrix.compliance === null ? "—" : `${matrix.compliance}%`} />
            <StatCard icon={CheckCircle2} tone="leaf" label="Conformes" value={count("CONFORME")} />
            <StatCard icon={AlertTriangle} tone="warn" label="A vencer" value={count("A_VENCER")} />
            <StatCard icon={Clock} tone="slate" label="Pendentes/em curso" value={count("PENDENTE") + count("EM_ANDAMENTO")} />
            <StatCard icon={XCircle} tone="danger" label="Vencidos" value={count("VENCIDO")} />
          </div>
          <form className="mb-4 flex flex-wrap gap-2">
            <input type="hidden" name="aba" value="situacao" />
            <select name="contrato" defaultValue={sp.contrato ?? ""} className="input w-auto" aria-label="Contrato"><option value="">Todos os contratos</option>{contracts.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}</select>
            <select name="funcao" defaultValue={sp.funcao ?? ""} className="input w-auto" aria-label="Função"><option value="">Todas as funções</option>{functions.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select>
            <select name="status" defaultValue={sp.status ?? ""} className="input w-auto" aria-label="Situação"><option value="">Todas as situações</option>{Object.entries(MATRIX_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select>
            <button className="btn-primary btn-sm">Filtrar</button>
          </form>
          {people.length === 0 ? (
            <EmptyState icon={ShieldCheck} title="Matriz sem dados" text="Cadastre funções, vincule colaboradores a elas e defina os requisitos de treinamento." action={ctx.can("matrix.manage") && <Link href="?aba=requisitos" className="btn-primary btn-sm">Definir requisitos</Link>} />
          ) : (
            <TableWrap>
              <table className="table">
                <thead><tr><th className="sticky left-0 z-10 min-w-[200px] bg-slate-50">Colaborador</th>{courseCols.map((c) => <th key={c.id} className="text-center" title={c.title}>{c.code}</th>)}</tr></thead>
                <tbody>
                  {people.map((p) => (
                    <tr key={p.memberId}>
                      <td className="sticky left-0 bg-white"><p className="font-medium text-navy-700">{p.memberName}</p><p className="text-xs text-slate-400">{p.jobFunction} · {p.contract ?? "—"}</p></td>
                      {courseCols.map((c) => {
                        const cell = cellMap.get(`${p.memberId}:${c.id}`);
                        return (
                          <td key={c.id} className="text-center">
                            {cell ? (
                              <span className={clsx("inline-block min-w-[72px] rounded-md px-2 py-1 text-[11px] font-bold", CELL[cell.status], !cell.mandatory && "opacity-60")} title={`${MATRIX_LABEL[cell.status]}${cell.expiresAt ? ` · vence ${fmtDate(cell.expiresAt)}` : ""}${cell.mandatory ? "" : " · recomendado"}`}>
                                {SHORT[cell.status]}
                                {cell.expiresAt && <span className="block font-normal">{fmtDate(cell.expiresAt)}</span>}
                              </span>
                            ) : <span className="text-slate-300">—</span>}
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableWrap>
          )}
          <p className="mt-3 text-xs text-slate-400">Células esmaecidas = treinamento recomendado (não entra no cálculo de conformidade). Vencimento = menor data entre a validade do certificado e a periodicidade do requisito.</p>
        </>
      )}

      {tab === "requisitos" && (
        <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
          <TableWrap>
            <table className="table">
              <thead><tr><th>Função</th><th>Treinamento</th><th>Abrangência</th><th>Tipo</th><th>Periodicidade</th><th>Fundamento</th>{ctx.can("matrix.manage") && <th></th>}</tr></thead>
              <tbody>
                {requirements.map((r) => (
                  <tr key={r.id}>
                    <td>{r.jobFunction.name}</td>
                    <td className="text-xs">{r.course.code} — {r.course.title}</td>
                    <td className="text-xs">{r.contract ? `Contrato ${r.contract.code}` : "Toda a empresa"}</td>
                    <td className="text-xs">{r.mandatory ? "Obrigatório" : "Recomendado"}</td>
                    <td className="text-xs">{r.periodicityMonths ? `${r.periodicityMonths} meses` : "—"}</td>
                    <td className="text-xs">{r.basis ?? "—"}{r.validatedBy && <span className="block text-slate-400">Validado por {r.validatedBy}</span>}</td>
                    {ctx.can("matrix.manage") && <td><form action={deleteRequirementAction}><input type="hidden" name="id" value={r.id} /><SubmitButton className="rounded p-1 text-slate-400 hover:text-danger" confirm="Remover este requisito?"><Trash2 className="h-4 w-4" /><span className="sr-only">Remover</span></SubmitButton></form></td>}
                  </tr>
                ))}
                {!requirements.length && <tr><td colSpan={7} className="text-slate-400">Nenhum requisito cadastrado.</td></tr>}
              </tbody>
            </table>
          </TableWrap>
          {ctx.can("matrix.manage") && (
            <form action={saveRequirementAction} className="card h-fit space-y-3 p-5">
              <h2 className="font-semibold">Novo requisito</h2>
              <div><label className="label" htmlFor="jobFunctionId">Função</label><select id="jobFunctionId" name="jobFunctionId" className="input" required><option value="">Selecione…</option>{functions.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>
              <div><label className="label" htmlFor="courseId">Treinamento</label><select id="courseId" name="courseId" className="input" required><option value="">Selecione…</option>{courses.map((c) => <option key={c.id} value={c.id}>{c.code} — {c.title}</option>)}</select></div>
              <div><label className="label" htmlFor="contractId">Abrangência</label><select id="contractId" name="contractId" className="input"><option value="">Toda a empresa</option>{contracts.map((c) => <option key={c.id} value={c.id}>Somente contrato {c.code}</option>)}</select></div>
              <div><label className="label" htmlFor="periodicityMonths">Periodicidade / reciclagem (meses)</label><input id="periodicityMonths" name="periodicityMonths" type="number" min={1} className="input" placeholder="em branco = sem periodicidade" /></div>
              <div><label className="label" htmlFor="basis">Fundamento</label><input id="basis" name="basis" className="input" placeholder="Ex.: NR-35 item x.x / cláusula contratual / PGR" /></div>
              <div><label className="label" htmlFor="validatedBy">Validado por</label><input id="validatedBy" name="validatedBy" className="input" placeholder="Nome e registro do responsável" /></div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="mandatory" defaultChecked className="h-4 w-4 accent-[#003B73]" /> Obrigatório</label>
              <Notice>Periodicidades e exigências devem ser validadas pelo responsável técnico com base na legislação e nos requisitos do cliente. O sistema não as presume.</Notice>
              <SubmitButton>Adicionar requisito</SubmitButton>
            </form>
          )}
        </div>
      )}
    </>
  );
}
