import Link from "next/link";
import { Award, BookOpen, CalendarClock, CheckCircle2, Clock, GraduationCap, Hourglass, Percent, Target, Timer, Users, XCircle } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { memberScope } from "@/lib/scope";
import { dashboardData } from "@/lib/services/dashboard";
import { acceptPrivacyAction } from "@/lib/actions/auth";
import { Badge, Flash, PageHeader, ProgressBar, StatCard, EmptyState } from "@/components/ui";
import { MonthlyChart, StatusDonut } from "@/components/charts";
import { CATEGORIES, CERT_STATUS, CLASSIFICATION_LABEL, ENROLLMENT_STATUS, certDisplayStatus } from "@/lib/labels";
import { fmtDate } from "@/lib/domain/format";
import { MATRIX_LABEL } from "@/lib/domain/matrix";

export const metadata = { title: "Painel" };

type SP = Record<string, string | undefined>;

export default async function Dashboard({ searchParams }: { searchParams: Promise<SP> }) {
  const ctx = await requireOrg();
  const sp = await searchParams;
  const flash = <Flash ok={sp.ok} error={sp.error === "acesso-negado" ? "Você não tem permissão para acessar esse recurso." : sp.error} />;
  const privacy = !ctx.user.privacyAcceptedAt && (
    <form action={acceptPrivacyAction} className="card mb-6 flex flex-col gap-3 border-l-4 border-l-leaf-500 p-5 sm:flex-row sm:items-center sm:justify-between">
      <p className="text-sm text-slate-600">Para continuar, leia e confirme ciência da <Link href="/privacidade" target="_blank">Política de Privacidade</Link> sobre o tratamento dos seus dados de capacitação.</p>
      <button className="btn-accent btn-sm shrink-0">Li e estou ciente</button>
    </form>
  );

  if (!ctx.can("dashboard.view")) return <><>{flash}{privacy}</><LearnerHome memberId={ctx.member!.id} name={ctx.user.name} /></>;

  const scope = memberScope(ctx);
  const filters = {
    contractId: sp.contrato || undefined,
    projectId: sp.projeto || undefined,
    unitId: sp.unidade || undefined,
    departmentId: sp.area || undefined,
    jobFunctionId: sp.funcao || undefined,
    category: sp.categoria || undefined,
    classification: sp.tipo || undefined,
    status: sp.status || undefined,
    from: sp.de ? new Date(`${sp.de}T00:00:00`) : undefined,
    to: sp.ate ? new Date(`${sp.ate}T23:59:59`) : undefined,
  };
  const [d, contracts, projects, units, departments, functions] = await Promise.all([
    dashboardData(ctx.orgId, scope, filters),
    db.contract.findMany({ where: { organizationId: ctx.orgId, ...(ctx.role === "MANAGER" && ctx.member?.contractId ? { id: ctx.member.contractId } : {}) }, orderBy: { code: "asc" } }),
    db.project.findMany({ where: { contract: { organizationId: ctx.orgId } }, orderBy: { name: "asc" } }),
    db.unit.findMany({ where: { organizationId: ctx.orgId }, orderBy: { name: "asc" } }),
    db.department.findMany({ where: { organizationId: ctx.orgId }, orderBy: { name: "asc" } }),
    db.jobFunction.findMany({ where: { organizationId: ctx.orgId }, orderBy: { name: "asc" } }),
  ]);
  const k = d.kpis;
  const sel = (name: string, label: string, opts: { v: string; l: string }[]) => (
    <div>
      <label className="label" htmlFor={name}>{label}</label>
      <select id={name} name={name} defaultValue={sp[name] ?? ""} className="input">
        <option value="">Todos</option>
        {opts.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
      </select>
    </div>
  );
  const qs = new URLSearchParams(Object.entries(sp).filter(([, v]) => v) as [string, string][]).toString();

  return (
    <>
      {flash}
      {privacy}
      <PageHeader
        eyebrow={ctx.orgName}
        title="Painel de capacitação"
        subtitle="Indicadores calculados em tempo real a partir dos registros da plataforma."
        actions={ctx.can("reports.export") && <Link href={`/app/relatorios?${qs}`} className="btn-ghost btn-sm">Exportar relatórios</Link>}
      />
      <details className="card mb-6 p-4" open={Object.values(filters).some(Boolean)}>
        <summary className="cursor-pointer text-sm font-semibold text-navy-600">Filtros</summary>
        <form className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {sel("contrato", "Contrato", contracts.map((c) => ({ v: c.id, l: `${c.code} — ${c.name}` })))}
          {sel("projeto", "Projeto", projects.map((c) => ({ v: c.id, l: c.name })))}
          {sel("unidade", "Unidade", units.map((c) => ({ v: c.id, l: c.name })))}
          {sel("area", "Área", departments.map((c) => ({ v: c.id, l: c.name })))}
          {sel("funcao", "Função", functions.map((c) => ({ v: c.id, l: c.name })))}
          {sel("categoria", "Categoria", CATEGORIES.map((c) => ({ v: c, l: c })))}
          {sel("tipo", "Tipo de treinamento", Object.entries(CLASSIFICATION_LABEL).map(([v, l]) => ({ v, l })))}
          {sel("status", "Status", Object.entries(ENROLLMENT_STATUS).map(([v, s]) => ({ v, l: s.label })))}
          <div><label className="label" htmlFor="de">De</label><input id="de" name="de" type="date" defaultValue={sp.de} className="input" /></div>
          <div><label className="label" htmlFor="ate">Até</label><input id="ate" name="ate" type="date" defaultValue={sp.ate} className="input" /></div>
          <div className="flex gap-2 sm:col-span-2 lg:col-span-5">
            <button className="btn-primary btn-sm">Aplicar</button>
            <Link href="/app" className="btn-ghost btn-sm">Limpar</Link>
          </div>
        </form>
      </details>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard icon={Users} label="Colaboradores" value={k.members} />
        <StatCard icon={BookOpen} label="Treinamentos disponíveis" value={k.courses} hint="cursos publicados" />
        <StatCard icon={Target} tone="leaf" label="Conformidade" value={k.compliance === null ? "—" : `${k.compliance.toLocaleString("pt-BR")}%`} hint={k.compliance === null ? "configure a matriz de capacitação" : "requisitos obrigatórios atendidos"} />
        <StatCard icon={Percent} label="Média nas avaliações" value={k.avgScore === null ? "—" : `${k.avgScore.toLocaleString("pt-BR")}%`} />
        <StatCard icon={CheckCircle2} tone="leaf" label="Concluídos" value={k.completed} />
        <StatCard icon={Hourglass} label="Em andamento" value={k.inProgress} />
        <StatCard icon={Clock} tone="slate" label="Pendentes" value={k.pending} hint="atribuídos e não iniciados" />
        <StatCard icon={Timer} label="Horas de treinamento" value={k.hours.toLocaleString("pt-BR")} hint="concluídas" />
        <StatCard icon={Award} tone="leaf" label="Certificados emitidos" value={k.certsValid} hint="status válido" />
        <StatCard icon={CalendarClock} tone="warn" label="A vencer (30 dias)" value={k.certsExpiring} />
        <StatCard icon={XCircle} tone="danger" label="Certificados vencidos" value={k.certsExpired} />
        <StatCard icon={GraduationCap} tone="danger" label="Reprovações" value={k.failed} hint="tentativas esgotadas" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        <div className="card p-5 lg:col-span-2">
          <h2 className="font-semibold">Evolução — últimos 6 meses</h2>
          <MonthlyChart data={d.monthly} />
        </div>
        <div className="card p-5">
          <h2 className="font-semibold">Situação das matrículas</h2>
          <StatusDonut data={d.statusChart} />
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <div className="card p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Matriz de capacitação</h2>{ctx.can("matrix.view") && <Link href="/app/matriz" className="text-sm">Ver matriz →</Link>}</div>
          {d.matrixSummary.total === 0 ? (
            <p className="mt-6 text-sm text-slate-500">Nenhum requisito obrigatório cadastrado para o escopo.</p>
          ) : (
            <ul className="mt-4 space-y-3">
              {(["CONFORME", "A_VENCER", "EM_ANDAMENTO", "PENDENTE", "VENCIDO"] as const).map((s) => {
                const n = d.matrixSummary.byStatus[s] ?? 0;
                return (
                  <li key={s}>
                    <div className="mb-1 flex justify-between text-sm"><span>{MATRIX_LABEL[s]}</span><span className="tabular-nums text-slate-500">{n}</span></div>
                    <ProgressBar value={(n / d.matrixSummary.total) * 100} tone={s === "CONFORME" || s === "A_VENCER" ? "leaf" : "navy"} />
                  </li>
                );
              })}
            </ul>
          )}
        </div>
        <div className="card p-5">
          <div className="flex items-center justify-between"><h2 className="font-semibold">Últimos certificados</h2><Link href="/app/certificados" className="text-sm">Ver todos →</Link></div>
          {d.recentCerts.length === 0 ? <p className="mt-6 text-sm text-slate-500">Nenhum certificado emitido ainda.</p> : (
            <ul className="mt-3 divide-y divide-slate-100">
              {d.recentCerts.map((c) => {
                const st = CERT_STATUS[certDisplayStatus(c)];
                return (
                  <li key={c.id} className="flex items-center justify-between gap-3 py-2.5 text-sm">
                    <div className="min-w-0"><p className="truncate font-medium text-navy-700">{c.holderName}</p><p className="truncate text-xs text-slate-500">{c.courseTitle} · {fmtDate(c.issuedAt)}</p></div>
                    <Badge tone={st.tone}>{st.label}</Badge>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>
    </>
  );
}

async function LearnerHome({ memberId, name }: { memberId: string; name: string }) {
  const enrollments = await db.enrollment.findMany({
    where: { memberId, status: { not: "CANCELLED" } },
    include: { version: { include: { course: true, modules: { include: { _count: { select: { lessons: true } } } } } }, progress: { where: { completedAt: { not: null } }, select: { id: true } } },
    orderBy: [{ dueDate: "asc" }, { createdAt: "desc" }],
  });
  const certs = await db.certificate.findMany({ where: { enrollment: { memberId } }, orderBy: { issuedAt: "desc" } });
  const open = enrollments.filter((e) => ["ASSIGNED", "IN_PROGRESS", "AWAITING_PRACTICAL"].includes(e.status));
  const now = new Date();
  const expiring = certs.filter((c) => c.status === "VALID" && c.validUntil && c.validUntil.getTime() - now.getTime() < 30 * 86_400_000);
  return (
    <>
      <PageHeader eyebrow="Bem-vindo(a)" title={`Olá, ${name.split(" ")[0]}!`} subtitle="Acompanhe sua trilha de aprendizagem e seus certificados." />
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard icon={GraduationCap} label="Em aberto" value={open.length} />
        <StatCard icon={CheckCircle2} tone="leaf" label="Concluídos" value={enrollments.filter((e) => e.status === "COMPLETED").length} />
        <StatCard icon={Award} tone={expiring.length ? "warn" : "leaf"} label="Certificados" value={certs.filter((c) => c.status === "VALID").length} hint={expiring.length ? `${expiring.length} vencendo/vencido(s)` : "válidos"} />
      </div>
      <h2 className="mb-3 mt-8 text-lg font-bold">Continue de onde parou</h2>
      {open.length === 0 ? (
        <EmptyState icon={BookOpen} title="Nenhum treinamento pendente" text="Explore a biblioteca para conhecer os cursos disponíveis." action={<Link href="/app/cursos" className="btn-primary btn-sm">Abrir biblioteca</Link>} />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {open.map((e) => {
            const total = e.version.modules.reduce((a, m) => a + m._count.lessons, 0);
            const pct = total ? (e.progress.length / total) * 100 : 0;
            const st = ENROLLMENT_STATUS[e.status];
            return (
              <Link key={e.id} href={`/app/aprender/${e.id}`} className="card block p-5 no-underline transition hover:-translate-y-0.5 hover:shadow-lg">
                <div className="flex items-start justify-between gap-3">
                  <div><p className="text-xs font-semibold text-slate-500">{e.version.course.code}</p><p className="font-semibold text-navy-700">{e.version.course.title}</p></div>
                  <Badge tone={st.tone}>{st.label}</Badge>
                </div>
                <div className="mt-4"><ProgressBar value={pct} /><p className="mt-1.5 text-xs text-slate-500">{e.progress.length}/{total} aulas{e.dueDate && ` · prazo ${fmtDate(e.dueDate)}`}</p></div>
              </Link>
            );
          })}
        </div>
      )}
    </>
  );
}
