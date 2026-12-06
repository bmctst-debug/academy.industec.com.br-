import Link from "next/link";
import { Plus, Settings2 } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { createCourseAction } from "@/lib/actions/courses";
import { Badge, EmptyState, Flash, PageHeader, TableWrap } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { CATEGORIES, CLASSIFICATION_LABEL, COURSE_STATUS } from "@/lib/labels";
import { fmtDate } from "@/lib/domain/format";

export const metadata = { title: "Gestão de cursos" };

export default async function Page({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; status?: string }> }) {
  const ctx = await requireOrg("courses.manage");
  const sp = await searchParams;
  const courses = await db.course.findMany({
    where: { organizationId: ctx.orgId, ...(sp.status && { status: sp.status as "DRAFT" }) },
    include: { versions: { orderBy: { version: "desc" }, take: 1 }, _count: { select: { versions: true } } },
    orderBy: [{ status: "asc" }, { code: "asc" }],
  });
  return (
    <>
      <Flash ok={sp.ok} error={sp.error} />
      <PageHeader title="Gestão de cursos" subtitle="Crie, versione e publique treinamentos. Versões publicadas são imutáveis; alterações geram nova versão." />
      <details className="card mb-6 p-5" open={courses.length === 0}>
        <summary className="flex cursor-pointer items-center gap-2 font-semibold text-navy-600"><Plus className="h-4 w-4" /> Novo curso</summary>
        <form action={createCourseAction} className="mt-4 grid gap-4 md:grid-cols-4">
          <div><label className="label" htmlFor="code">Código</label><input id="code" name="code" className="input uppercase" placeholder="SSMA-APR" required /></div>
          <div className="md:col-span-3"><label className="label" htmlFor="title">Título</label><input id="title" name="title" className="input" required /></div>
          <div className="md:col-span-2"><label className="label" htmlFor="category">Categoria</label><select id="category" name="category" className="input">{CATEGORIES.map((c) => <option key={c}>{c}</option>)}</select></div>
          <div className="md:col-span-2"><label className="label" htmlFor="classification">Classificação</label><select id="classification" name="classification" className="input">{Object.entries(CLASSIFICATION_LABEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></div>
          <div className="md:col-span-4"><SubmitButton>Criar curso</SubmitButton></div>
        </form>
      </details>
      <div className="mb-3 flex gap-2 text-sm">
        {[["", "Todos"], ["PUBLISHED", "Publicados"], ["DRAFT", "Rascunhos"], ["ARCHIVED", "Arquivados"]].map(([v, l]) => (
          <Link key={v} href={v ? `?status=${v}` : "?"} className={`rounded-full px-3 py-1 no-underline ${(sp.status ?? "") === v ? "bg-navy-500 text-white" : "bg-white text-slate-600 ring-1 ring-slate-200"}`}>{l}</Link>
        ))}
      </div>
      {courses.length === 0 ? <EmptyState icon={Settings2} title="Nenhum curso" /> : (
        <TableWrap>
          <table className="table">
            <thead><tr><th>Código</th><th>Curso</th><th>Classificação</th><th>Versão</th><th>Situação</th><th></th></tr></thead>
            <tbody>
              {courses.map((c) => {
                const v = c.versions[0];
                return (
                  <tr key={c.id}>
                    <td className="font-mono text-xs font-bold text-navy-500">{c.code}</td>
                    <td><p className="font-medium text-navy-700">{c.title}</p><p className="text-xs text-slate-400">{c.category}</p></td>
                    <td className="text-xs">{CLASSIFICATION_LABEL[c.classification]}</td>
                    <td className="text-xs">v{v?.version} {v?.status === "DRAFT" ? <Badge tone="amber">rascunho</Badge> : <span className="text-slate-400">· {fmtDate(v?.publishedAt)}</span>}</td>
                    <td><Badge tone={COURSE_STATUS[c.status].tone}>{COURSE_STATUS[c.status].label}</Badge></td>
                    <td className="text-right"><Link href={`/app/admin/cursos/${c.id}`} className="btn-ghost btn-sm">Editar</Link></td>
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
