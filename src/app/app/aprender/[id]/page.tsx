import Link from "next/link";
import { notFound } from "next/navigation";
import { AlignLeft, CheckCircle2, Circle, ClipboardCheck, FileText, PlayCircle, Award } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { completeLessonAction } from "@/lib/actions/learning";
import { renderMarkdown } from "@/lib/markdown";
import { BackLink, Badge, Flash, Notice, ProgressBar } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { StudyTimer, VideoPlayer } from "@/components/player";
import { ENROLLMENT_STATUS } from "@/lib/labels";

const ICON = { VIDEO: PlayCircle, PDF: FileText, TEXT: AlignLeft };

export default async function Player({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ aula?: string; error?: string; fim?: string }> }) {
  const ctx = await requireOrg("learn");
  const { id } = await params;
  const sp = await searchParams;
  const e = await db.enrollment.findFirst({
    where: { id, memberId: ctx.member?.id ?? "__none__" },
    include: {
      version: { include: { course: true, modules: { orderBy: { order: "asc" }, include: { lessons: { orderBy: { order: "asc" } } } }, _count: { select: { questions: { where: { active: true } } } } } },
      progress: true,
      certificates: { where: { status: "VALID" }, select: { id: true } },
    },
  });
  if (!e) notFound();
  const lessons = e.version.modules.flatMap((m) => m.lessons);
  const prog = new Map(e.progress.map((p) => [p.lessonId, p]));
  const doneCount = lessons.filter((l) => prog.get(l.id)?.completedAt).length;
  const firstPending = lessons.find((l) => !prog.get(l.id)?.completedAt);
  const current = lessons.find((l) => l.id === sp.aula) ?? (sp.fim ? undefined : firstPending ?? lessons[0]);
  const p = current ? prog.get(current.id) : undefined;
  const readOnly = !["ASSIGNED", "IN_PROGRESS"].includes(e.status);
  const allDone = doneCount === lessons.length;
  const st = ENROLLMENT_STATUS[e.status];

  return (
    <>
      <BackLink href="/app/meus-cursos">Meus treinamentos</BackLink>
      <div className="mb-5 flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div>
          <p className="text-xs font-semibold text-slate-500">{e.version.course.code} · versão {e.version.version}</p>
          <h1 className="text-xl font-bold md:text-2xl">{e.version.course.title}</h1>
        </div>
        <Badge tone={st.tone}>{st.label}</Badge>
      </div>
      <Flash error={sp.error} />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="min-w-0">
          {current ? (
            <>
              <h2 className="mb-3 text-lg font-semibold">{current.title}</h2>
              {current.type === "VIDEO" && current.assetId ? (
                <VideoPlayer
                  enrollmentId={e.id}
                  lessonId={current.id}
                  src={`/api/assets/${current.assetId}`}
                  captionsSrc={current.captionsAssetId ? `/api/assets/${current.captionsAssetId}` : undefined}
                  resumeAt={p?.lastPosition ?? 0}
                  initialMax={p?.maxPosition ?? 0}
                  duration={current.durationSeconds}
                  completed={!!p?.completedAt}
                  readOnly={readOnly}
                />
              ) : current.type === "PDF" && current.assetId ? (
                <div className="card overflow-hidden">
                  <iframe title={current.title} src={`/api/assets/${current.assetId}#toolbar=0`} className="h-[70vh] w-full" />
                  <p className="border-t border-slate-100 px-4 py-2 text-xs text-slate-500">Problemas para visualizar? <a href={`/api/assets/${current.assetId}`} target="_blank" rel="noreferrer">Abrir o documento em nova aba</a>.</p>
                </div>
              ) : current.type === "TEXT" ? (
                <article className="card prose-lesson p-6 text-slate-700 md:p-8" dangerouslySetInnerHTML={{ __html: renderMarkdown(current.body ?? "") }} />
              ) : (
                <Notice tone="warn">Conteúdo desta aula ainda não foi enviado.</Notice>
              )}
              {current.type !== "VIDEO" && current.body && current.type !== "TEXT" && (
                <article className="card prose-lesson mt-4 p-6 text-sm" dangerouslySetInnerHTML={{ __html: renderMarkdown(current.body) }} />
              )}
              {current.type !== "VIDEO" && (
                <StudyTimer enrollmentId={e.id} lessonId={current.id} initialSeconds={p?.secondsSpent ?? 0} minSeconds={current.minSeconds} completed={!!p?.completedAt} readOnly={readOnly}>
                  <form action={completeLessonAction}>
                    <input type="hidden" name="enrollmentId" value={e.id} />
                    <input type="hidden" name="lessonId" value={current.id} />
                    <SubmitButton className="btn-accent btn-sm">Concluir aula e avançar</SubmitButton>
                  </form>
                </StudyTimer>
              )}
              {current.type === "VIDEO" && p?.completedAt && (
                <div className="mt-4 flex justify-end">
                  {(() => {
                    const idx = lessons.findIndex((l) => l.id === current.id);
                    const next = lessons[idx + 1];
                    return next ? <Link href={`?aula=${next.id}`} className="btn-accent btn-sm">Próxima aula →</Link> : <Link href="?fim=1" className="btn-accent btn-sm">Ir para a avaliação →</Link>;
                  })()}
                </div>
              )}
            </>
          ) : (
            <FinalStep enrollmentId={e.id} status={e.status} allDone={allDone} hasAssessment={e.version.requiresAssessment && e.version._count.questions > 0} requiresPractical={e.version.requiresPractical} hasCert={e.certificates.length > 0} />
          )}
        </div>

        <aside className="card h-fit p-4 lg:sticky lg:top-6">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Seu progresso</p>
          <div className="mt-2"><ProgressBar value={lessons.length ? (doneCount / lessons.length) * 100 : 0} /></div>
          <p className="mt-1 text-xs text-slate-500">{doneCount} de {lessons.length} aulas concluídas</p>
          <nav className="mt-4 space-y-4" aria-label="Módulos do curso">
            {e.version.modules.map((m, i) => (
              <div key={m.id}>
                <p className="mb-1 text-xs font-bold text-navy-600">Módulo {i + 1} · {m.title}</p>
                <ul className="space-y-0.5">
                  {m.lessons.map((l) => {
                    const I = ICON[l.type];
                    const done = !!prog.get(l.id)?.completedAt;
                    const active = current?.id === l.id;
                    return (
                      <li key={l.id}>
                        <Link href={`?aula=${l.id}`} className={`flex items-center gap-2 rounded-lg px-2 py-2 text-sm no-underline ${active ? "bg-navy-50 font-semibold text-navy-700" : "text-slate-600 hover:bg-slate-50"}`}>
                          {done ? <CheckCircle2 className="h-4 w-4 shrink-0 text-leaf-600" /> : <Circle className="h-4 w-4 shrink-0 text-slate-300" />}
                          <span className="flex-1">{l.title}</span>
                          <I className="h-3.5 w-3.5 text-slate-400" />
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))}
            <Link href="?fim=1" className={`flex items-center gap-2 rounded-lg px-2 py-2 text-sm font-semibold no-underline ${!current ? "bg-navy-50 text-navy-700" : "text-slate-600 hover:bg-slate-50"}`}>
              <ClipboardCheck className="h-4 w-4 text-navy-400" /> Avaliação e certificado
            </Link>
          </nav>
        </aside>
      </div>
    </>
  );
}

function FinalStep({ enrollmentId, status, allDone, hasAssessment, requiresPractical, hasCert }: { enrollmentId: string; status: string; allDone: boolean; hasAssessment: boolean; requiresPractical: boolean; hasCert: boolean }) {
  return (
    <div className="card p-8 text-center">
      <div className="mx-auto mb-3 inline-flex rounded-2xl bg-leaf-50 p-3 text-leaf-600">{hasCert ? <Award className="h-8 w-8" /> : <ClipboardCheck className="h-8 w-8" />}</div>
      {status === "COMPLETED" ? (
        <>
          <h2 className="text-xl font-bold">Treinamento concluído!</h2>
          <p className="mt-1 text-sm text-slate-500">Seu certificado foi emitido automaticamente.</p>
          <Link href="/app/certificados" className="btn-accent mt-5">Ver meus certificados</Link>
        </>
      ) : status === "AWAITING_PRACTICAL" ? (
        <>
          <h2 className="text-xl font-bold">Parte teórica concluída</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">Este treinamento exige atividade prática supervisionada. O certificado será emitido após o registro da prática pelo instrutor.</p>
        </>
      ) : status === "FAILED" ? (
        <>
          <h2 className="text-xl font-bold">Tentativas esgotadas</h2>
          <p className="mt-1 text-sm text-slate-500">Procure o instrutor ou a equipe de SSMA para orientação e liberação de nova tentativa.</p>
          <Link href={`/app/aprender/${enrollmentId}/avaliacao`} className="btn-ghost mt-5">Ver histórico de avaliações</Link>
        </>
      ) : !allDone ? (
        <>
          <h2 className="text-xl font-bold">Conclua todas as aulas</h2>
          <p className="mt-1 text-sm text-slate-500">A avaliação final é liberada após a conclusão de todo o conteúdo.</p>
        </>
      ) : hasAssessment ? (
        <>
          <h2 className="text-xl font-bold">Conteúdo concluído!</h2>
          <p className="mt-1 text-sm text-slate-500">Agora realize a avaliação final para obter seu certificado.</p>
          <Link href={`/app/aprender/${enrollmentId}/avaliacao`} className="btn-accent mt-5">Ir para a avaliação</Link>
        </>
      ) : (
        <>
          <h2 className="text-xl font-bold">Conteúdo concluído</h2>
          <p className="mt-1 text-sm text-slate-500">{requiresPractical ? "Aguardando registro de atividade prática." : "Aguardando processamento."}</p>
        </>
      )}
    </div>
  );
}
