import Link from "next/link";
import { BookOpen, Clock, Search } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, EmptyState, Flash, PageHeader } from "@/components/ui";
import { CATEGORIES, CLASSIFICATION_LABEL } from "@/lib/labels";
import { fmtHours } from "@/lib/domain/format";

export const metadata = { title: "Biblioteca" };

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string; categoria?: string; error?: string }> }) {
  const ctx = await requireOrg();
  const sp = await searchParams;
  const where: Prisma.CourseWhereInput = {
    organizationId: ctx.orgId,
    status: "PUBLISHED",
    ...(sp.categoria && { category: sp.categoria }),
    ...(sp.q && { OR: [{ title: { contains: sp.q, mode: "insensitive" } }, { code: { contains: sp.q, mode: "insensitive" } }] }),
  };
  const courses = await db.course.findMany({
    where,
    include: { versions: { where: { status: "PUBLISHED" }, orderBy: { version: "desc" }, take: 1 } },
    orderBy: [{ category: "asc" }, { title: "asc" }],
  });
  const groups = new Map<string, typeof courses>();
  for (const c of courses) groups.set(c.category, [...(groups.get(c.category) ?? []), c]);
  return (
    <>
      <Flash error={sp.error} />
      <PageHeader title="Biblioteca de treinamentos" subtitle="Catálogo de cursos publicados pela sua empresa." />
      <form className="mb-6 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-3.5 h-4 w-4 text-slate-400" />
          <label htmlFor="q" className="sr-only">Buscar</label>
          <input id="q" name="q" defaultValue={sp.q} placeholder="Buscar por nome ou código (ex.: NR-35)" className="input pl-9" />
        </div>
        <label htmlFor="categoria" className="sr-only">Categoria</label>
        <select id="categoria" name="categoria" defaultValue={sp.categoria ?? ""} className="input sm:w-64">
          <option value="">Todas as categorias</option>
          {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
        </select>
        <button className="btn-primary">Filtrar</button>
      </form>
      {courses.length === 0 ? (
        <EmptyState icon={BookOpen} title="Nenhum curso encontrado" text="Ajuste os filtros ou aguarde a publicação de novos treinamentos." />
      ) : (
        [...groups.entries()].map(([cat, list]) => (
          <section key={cat} className="mb-8">
            <h2 className="mb-3 text-sm font-bold uppercase tracking-widest text-slate-500">{cat}</h2>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {list.map((c) => {
                const v = c.versions[0];
                return (
                  <Link key={c.id} href={`/app/cursos/${c.id}`} className="card group flex flex-col p-5 no-underline transition hover:-translate-y-0.5 hover:shadow-lg">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="rounded-lg bg-navy-500 px-2 py-1 font-mono text-xs font-bold text-white">{c.code}</span>
                      <Badge tone="blue">{CLASSIFICATION_LABEL[c.classification]}</Badge>
                    </div>
                    <p className="font-semibold text-navy-700 group-hover:text-navy-500">{c.title}</p>
                    {v?.objective && <p className="mt-1 line-clamp-2 text-sm text-slate-500">{v.objective}</p>}
                    <p className="mt-auto flex items-center gap-1.5 pt-4 text-xs text-slate-500"><Clock className="h-3.5 w-3.5" /> {fmtHours(v?.workloadHours)}{v?.validityMonths ? ` · validade ${v.validityMonths} meses` : ""}</p>
                  </Link>
                );
              })}
            </div>
          </section>
        ))
      )}
    </>
  );
}
