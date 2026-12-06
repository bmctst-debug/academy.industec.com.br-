import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { Badge, EmptyState, PageHeader, ProgressBar } from "@/components/ui";
import { ENROLLMENT_STATUS } from "@/lib/labels";
import { fmtDate } from "@/lib/domain/format";

export const metadata = { title: "Meus treinamentos" };

export default async function Page() {
  const ctx = await requireOrg("learn");
  const enrollments = await db.enrollment.findMany({
    where: { memberId: ctx.member?.id ?? "__none__", status: { not: "CANCELLED" } },
    include: { version: { include: { course: true, modules: { include: { _count: { select: { lessons: true } } } } } }, progress: { where: { completedAt: { not: null } }, select: { id: true } }, certificates: { where: { status: "VALID" }, select: { id: true } } },
    orderBy: { createdAt: "desc" },
  });
  return (
    <>
      <PageHeader title="Meus treinamentos" subtitle="Sua trilha de aprendizagem, com progresso e situação de cada curso." actions={<a className="btn-ghost btn-sm" href="/api/reports/historico?formato=pdf">Baixar meu histórico (PDF)</a>} />
      {enrollments.length === 0 ? (
        <EmptyState icon={GraduationCap} title="Você ainda não tem treinamentos" text="Os cursos atribuídos pela sua empresa aparecerão aqui." action={<Link href="/app/cursos" className="btn-primary btn-sm">Ver biblioteca</Link>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {enrollments.map((e) => {
            const total = e.version.modules.reduce((a, m) => a + m._count.lessons, 0);
            const st = ENROLLMENT_STATUS[e.status];
            return (
              <Link key={e.id} href={`/app/aprender/${e.id}`} className="card group flex flex-col overflow-hidden no-underline transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="h-2 bg-gradient-to-r from-navy-500 to-leaf-500" />
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start justify-between gap-2"><span className="text-xs font-semibold text-slate-500">{e.version.course.code} · v{e.version.version}</span><Badge tone={st.tone}>{st.label}</Badge></div>
                  <p className="mt-1 font-semibold text-navy-700 group-hover:text-navy-500">{e.version.course.title}</p>
                  <div className="mt-auto pt-4">
                    <ProgressBar value={total ? (e.progress.length / total) * 100 : 0} />
                    <p className="mt-1.5 text-xs text-slate-500">{e.progress.length}/{total} aulas{e.dueDate && ` · prazo ${fmtDate(e.dueDate)}`}{e.certificates.length > 0 && " · certificado disponível"}</p>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
