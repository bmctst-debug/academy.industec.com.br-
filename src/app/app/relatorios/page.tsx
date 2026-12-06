import { FileSpreadsheet, FileText } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { memberScope } from "@/lib/scope";
import { PageHeader } from "@/components/ui";
import { REPORT_TYPES } from "@/lib/services/reports";

export const metadata = { title: "Relatórios" };

const DESC: Record<string, string> = {
  certificados: "Todos os certificados emitidos no período, com situação atual.",
  vencimentos: "Certificados vencidos e que vencem nos próximos 60 dias.",
  matriz: "Situação de cada colaborador frente aos requisitos da matriz.",
  capacitacoes: "Matrículas por colaborador, contrato e função, com notas.",
  indicadores: "Concluídos, horas, certificados e taxa de aprovação por mês.",
  auditoria: "Registro das ações realizadas na plataforma (para auditorias).",
};

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const ctx = await requireOrg("reports.export");
  const sp = await searchParams;
  const [contracts, functions, members] = await Promise.all([
    db.contract.findMany({ where: { organizationId: ctx.orgId, ...(ctx.role === "MANAGER" && ctx.member?.contractId ? { id: ctx.member.contractId } : {}) }, orderBy: { code: "asc" } }),
    db.jobFunction.findMany({ where: { organizationId: ctx.orgId }, orderBy: { name: "asc" } }),
    db.member.findMany({ where: { ...memberScope(ctx), active: true }, include: { user: { select: { name: true } } }, orderBy: { user: { name: "asc" } } }),
  ]);
  const types = Object.entries(REPORT_TYPES).filter(([k]) => k !== "historico" && (k !== "auditoria" || ctx.can("audit.view")));
  return (
    <>
      <PageHeader title="Relatórios" subtitle="Exportação em Excel (com filtros e colunas congeladas) ou PDF. Os dados respeitam seu escopo de acesso." />
      <form className="card mb-6 grid gap-3 p-5 md:grid-cols-4" id="filtros">
        <div><label className="label" htmlFor="contrato">Contrato</label><select id="contrato" name="contrato" defaultValue={sp.contrato ?? ""} className="input"><option value="">Todos</option>{contracts.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}</select></div>
        <div><label className="label" htmlFor="funcao">Função</label><select id="funcao" name="funcao" defaultValue={sp.funcao ?? ""} className="input"><option value="">Todas</option>{functions.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}</select></div>
        <div><label className="label" htmlFor="de">De</label><input id="de" name="de" type="date" defaultValue={sp.de} className="input" /></div>
        <div><label className="label" htmlFor="ate">Até</label><input id="ate" name="ate" type="date" defaultValue={sp.ate} className="input" /></div>
        <div className="md:col-span-4"><button className="btn-ghost btn-sm">Aplicar filtros aos links</button></div>
      </form>
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {types.map(([k, title]) => {
          const qs = new URLSearchParams(Object.entries({ contrato: sp.contrato, funcao: sp.funcao, de: sp.de, ate: sp.ate }).filter(([, v]) => v) as [string, string][]).toString();
          return (
            <div key={k} className="card flex flex-col p-5">
              <h2 className="font-semibold">{title}</h2>
              <p className="mt-1 flex-1 text-sm text-slate-500">{DESC[k]}</p>
              <div className="mt-4 flex gap-2">
                <a href={`/api/reports/${k}?formato=xlsx&${qs}`} className="btn-primary btn-sm"><FileSpreadsheet className="h-4 w-4" /> Excel</a>
                <a href={`/api/reports/${k}?formato=pdf&${qs}`} className="btn-ghost btn-sm" target="_blank" rel="noreferrer"><FileText className="h-4 w-4" /> PDF</a>
              </div>
            </div>
          );
        })}
        <form action="/api/reports/historico" target="_blank" className="card flex flex-col p-5">
          <h2 className="font-semibold">{REPORT_TYPES.historico}</h2>
          <p className="mt-1 text-sm text-slate-500">Todos os treinamentos de um colaborador.</p>
          <select name="membro" className="input mt-3" required aria-label="Colaborador"><option value="">Selecione o colaborador…</option>{members.map((m) => <option key={m.id} value={m.id}>{m.user.name}</option>)}</select>
          <div className="mt-3 flex gap-2">
            <button name="formato" value="pdf" className="btn-primary btn-sm"><FileText className="h-4 w-4" /> PDF</button>
            <button name="formato" value="xlsx" className="btn-ghost btn-sm"><FileSpreadsheet className="h-4 w-4" /> Excel</button>
          </div>
        </form>
      </div>
    </>
  );
}
