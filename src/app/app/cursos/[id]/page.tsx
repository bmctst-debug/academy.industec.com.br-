import Link from "next/link";
import { notFound } from "next/navigation";
import { FileText, PlayCircle, AlignLeft } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { selfEnrollAction } from "@/lib/actions/learning";
import { BackLink, Badge, Flash, Notice, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { CLASSIFICATION_LABEL, ENROLLMENT_STATUS, MODALITY_LABEL } from "@/lib/labels";
import { fmtDate, fmtHours } from "@/lib/domain/format";

const LESSON_ICON = { VIDEO: PlayCircle, PDF: FileText, TEXT: AlignLeft };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string }> }) {
  const ctx = await requireOrg();
  const { id } = await params;
  const sp = await searchParams;
  const course = await db.course.findFirst({
    where: { id, organizationId: ctx.orgId, ...(ctx.can("courses.view_all") ? {} : { status: "PUBLISHED" }) },
    include: { versions: { where: { status: "PUBLISHED" }, orderBy: { version: "desc" }, take: 1, include: { modules: { orderBy: { order: "asc" }, include: { lessons: { orderBy: { order: "asc" } } } }, _count: { select: { questions: { where: { active: true } } } } } } },
  });
  if (!course) notFound();
  const v = course.versions[0];
  const enrollment = ctx.member ? await db.enrollment.findFirst({ where: { memberId: ctx.member.id, version: { courseId: id } }, orderBy: { createdAt: "desc" } }) : null;
  const info: [string, React.ReactNode][] = v
    ? [
        ["Carga horária", fmtHours(v.workloadHours)],
        ["Modalidade", MODALITY_LABEL[v.modality]],
        ["Validade", v.validityMonths ? `${v.validityMonths} meses` : "Sem validade definida"],
        ["Nota mínima", `${v.passingScore}%`],
        ["Tentativas", String(v.maxAttempts)],
        ["Tempo de prova", v.timeLimitMinutes ? `${v.timeLimitMinutes} min` : "Livre"],
        ["Instrutor", v.instructorName ?? "—"],
        ["Versão", `v${v.version} · publicada em ${fmtDate(v.publishedAt)}`],
      ]
    : [];
  return (
    <>
      <BackLink href="/app/cursos">Biblioteca</BackLink>
      <Flash error={sp.error} />
      <PageHeader
        eyebrow={`${course.code} · ${course.category}`}
        title={course.title}
        actions={
          ctx.can("learn") && v ? (
            enrollment && enrollment.status !== "CANCELLED" ? (
              <Link href={`/app/aprender/${enrollment.id}`} className="btn-accent">{enrollment.status === "COMPLETED" ? "Revisar conteúdo" : "Continuar curso"}</Link>
            ) : course.selfEnroll ? (
              <form action={selfEnrollAction}><input type="hidden" name="courseId" value={course.id} /><SubmitButton className="btn-accent">Inscrever-me e iniciar</SubmitButton></form>
            ) : null
          ) : null
        }
      />
      {!v ? (
        <Notice tone="warn">Este curso ainda não possui versão publicada.</Notice>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            <div className="card p-6">
              <div className="mb-4 flex flex-wrap gap-2">
                <Badge tone="blue">{CLASSIFICATION_LABEL[course.classification]}</Badge>
                {v.requiresPractical && <Badge tone="amber">Exige atividade prática</Badge>}
                {enrollment && <Badge tone={ENROLLMENT_STATUS[enrollment.status].tone}>{ENROLLMENT_STATUS[enrollment.status].label}</Badge>}
              </div>
              {[["Objetivo", v.objective], ["Público-alvo", v.targetAudience], ["Pré-requisitos", v.prerequisites], ["Critérios de aprovação", v.approvalCriteria], ["Referências normativas", v.normativeReferences]].map(([k, t]) =>
                t ? (<div key={k} className="mb-4"><h3 className="text-sm font-bold">{k}</h3><p className="mt-1 whitespace-pre-line text-sm text-slate-600">{t}</p></div>) : null,
              )}
              {!enrollment && !course.selfEnroll && ctx.can("learn") && <Notice>Este treinamento é atribuído pela equipe de SSMA conforme sua função e contrato.</Notice>}
            </div>
            <div className="card p-6">
              <h2 className="mb-4 font-semibold">Conteúdo programático</h2>
              {v.syllabus && <p className="mb-5 whitespace-pre-line text-sm text-slate-600">{v.syllabus}</p>}
              <ol className="space-y-4">
                {v.modules.map((m, i) => (
                  <li key={m.id}>
                    <p className="text-sm font-semibold text-navy-700">Módulo {i + 1} — {m.title}</p>
                    <ul className="mt-2 space-y-1.5">
                      {m.lessons.map((l) => { const I = LESSON_ICON[l.type]; return <li key={l.id} className="flex items-center gap-2 text-sm text-slate-600"><I className="h-4 w-4 text-leaf-600" />{l.title}</li>; })}
                    </ul>
                  </li>
                ))}
                {v._count.questions > 0 && v.requiresAssessment && <li className="text-sm font-semibold text-navy-700">Avaliação final</li>}
              </ol>
            </div>
          </div>
          <aside className="card h-fit p-6">
            <dl className="space-y-3">
              {info.map(([k, val]) => (<div key={k}><dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{k}</dt><dd className="text-sm text-navy-700">{val}</dd></div>))}
            </dl>
          </aside>
        </div>
      )}
    </>
  );
}
