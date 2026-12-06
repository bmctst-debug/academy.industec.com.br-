import { Trash2 } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { deleteStructureAction, saveStructureAction } from "@/lib/actions/admin";
import { Flash, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { loadStructure } from "@/components/member-fields";

export const metadata = { title: "Estrutura organizacional" };

function Del({ kind, id }: { kind: string; id: string }) {
  return (
    <form action={deleteStructureAction}>
      <input type="hidden" name="kind" value={kind} /><input type="hidden" name="id" value={id} />
      <SubmitButton className="rounded p-1 text-slate-400 hover:text-danger" confirm="Remover este registro? Vínculos de colaboradores serão desfeitos e, no caso de contratos, projetos e requisitos associados serão removidos."><Trash2 className="h-4 w-4" /><span className="sr-only">Remover</span></SubmitButton>
    </form>
  );
}

export default async function Page({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string }> }) {
  const ctx = await requireOrg("structure.manage");
  const sp = await searchParams;
  const o = await loadStructure(db, ctx.orgId);
  const Section = ({ title, kind, items, fields }: { title: string; kind: string; items: { id: string; main: string; sub?: string | null }[]; fields: React.ReactNode }) => (
    <section className="card p-5">
      <h2 className="font-semibold">{title} <span className="text-sm font-normal text-slate-400">({items.length})</span></h2>
      <ul className="my-3 max-h-64 divide-y divide-slate-100 overflow-y-auto">
        {items.map((i) => (<li key={i.id} className="flex items-center justify-between gap-2 py-2 text-sm"><div><p className="text-navy-700">{i.main}</p>{i.sub && <p className="text-xs text-slate-400">{i.sub}</p>}</div><Del kind={kind} id={i.id} /></li>))}
        {!items.length && <li className="py-2 text-sm text-slate-400">Nenhum registro.</li>}
      </ul>
      <form action={saveStructureAction} className="space-y-2 rounded-xl bg-slate-50 p-3">
        <input type="hidden" name="kind" value={kind} />
        {fields}
        <SubmitButton className="btn-primary btn-sm">Adicionar</SubmitButton>
      </form>
    </section>
  );
  return (
    <>
      <Flash ok={sp.ok} error={sp.error} />
      <PageHeader title="Estrutura organizacional" subtitle="Contratos, projetos, unidades, áreas e funções usados no isolamento de dados, filtros e matriz de capacitação." />
      <div className="grid gap-6 lg:grid-cols-2">
        <Section title="Contratos" kind="contract" items={o.contracts.map((c) => ({ id: c.id, main: `${c.code} — ${c.name}`, sub: c.client }))} fields={<>
          <div className="grid grid-cols-3 gap-2"><input name="code" className="input" placeholder="Código" required aria-label="Código" /><input name="name" className="input col-span-2" placeholder="Nome" required aria-label="Nome" /></div>
          <input name="client" className="input" placeholder="Cliente" aria-label="Cliente" />
          <div className="grid grid-cols-2 gap-2"><input name="startsAt" type="date" className="input" aria-label="Início" /><input name="endsAt" type="date" className="input" aria-label="Término" /></div>
        </>} />
        <Section title="Projetos" kind="project" items={o.projects.map((p) => ({ id: p.id, main: p.name, sub: p.contract.code }))} fields={<>
          <select name="contractId" className="input" required aria-label="Contrato"><option value="">Contrato…</option>{o.contracts.map((c) => <option key={c.id} value={c.id}>{c.code}</option>)}</select>
          <input name="name" className="input" placeholder="Nome do projeto" required aria-label="Nome" />
        </>} />
        <Section title="Funções" kind="jobFunction" items={o.functions.map((f) => ({ id: f.id, main: f.name, sub: [f.cbo && `CBO ${f.cbo}`, f.ghe && `GHE ${f.ghe}`, f.risks].filter(Boolean).join(" · ") }))} fields={<>
          <input name="name" className="input" placeholder="Nome da função" required aria-label="Nome" />
          <div className="grid grid-cols-2 gap-2"><input name="cbo" className="input" placeholder="CBO" aria-label="CBO" /><input name="ghe" className="input" placeholder="GHE" aria-label="GHE" /></div>
          <input name="risks" className="input" placeholder="Riscos ocupacionais (conforme PGR)" aria-label="Riscos" />
          <input name="activities" className="input" placeholder="Atividades" aria-label="Atividades" />
        </>} />
        <div className="space-y-6">
          <Section title="Unidades" kind="unit" items={o.units.map((u) => ({ id: u.id, main: u.name, sub: u.city }))} fields={<div className="grid grid-cols-2 gap-2"><input name="name" className="input" placeholder="Nome" required aria-label="Nome" /><input name="city" className="input" placeholder="Cidade/UF" aria-label="Cidade" /></div>} />
          <Section title="Áreas" kind="department" items={o.departments.map((d) => ({ id: d.id, main: d.name }))} fields={<input name="name" className="input" placeholder="Nome da área" required aria-label="Nome" />} />
        </div>
      </div>
    </>
  );
}
