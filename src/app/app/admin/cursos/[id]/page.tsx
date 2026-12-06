import Link from "next/link";
import { notFound } from "next/navigation";
import { AlignLeft, ArrowDown, ArrowUp, FileText, PlayCircle, Trash2 } from "lucide-react";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import {
  addModuleAction, deleteLessonAction, deleteModuleAction, duplicateCourseAction, moveAction, newVersionAction, publishAction,
  saveLessonAction, saveQuestionAction, setCourseStatusAction, toggleQuestionAction, updateCourseAction, updateVersionAction,
} from "@/lib/actions/courses";
import { BackLink, Badge, Flash, Notice, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { Uploader } from "@/components/uploader";
import { storageDriverName } from "@/lib/storage";
import { CATEGORIES, CLASSIFICATION_LABEL, COURSE_STATUS, MODALITY_LABEL } from "@/lib/labels";
import { fmtDate, fmtDateTime } from "@/lib/domain/format";

const TABS = [["dados", "Dados e critérios"], ["conteudo", "Conteúdo"], ["avaliacao", "Avaliação"], ["versoes", "Publicação e versões"]] as const;
const ICON = { VIDEO: PlayCircle, PDF: FileText, TEXT: AlignLeft };
const TYPE_LABEL = { VIDEO: "Vídeo", PDF: "PDF / apresentação", TEXT: "Texto" };

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ aba?: string; ok?: string; error?: string; editar?: string }> }) {
  const ctx = await requireOrg("courses.manage");
  const { id } = await params;
  const sp = await searchParams;
  const tab = TABS.some(([t]) => t === sp.aba) ? sp.aba! : "dados";
  const course = await db.course.findFirst({
    where: { id, organizationId: ctx.orgId },
    include: {
      versions: {
        orderBy: { version: "desc" },
        include: {
          modules: { orderBy: { order: "asc" }, include: { lessons: { orderBy: { order: "asc" }, include: { asset: { select: { originalName: true } } } } } },
          questions: { orderBy: { order: "asc" }, include: { options: { orderBy: { order: "asc" } } } },
          _count: { select: { enrollments: true } },
        },
      },
    },
  });
  if (!course) notFound();
  const v = course.versions[0];
  const editable = v.status === "DRAFT";
  const hidden = <input type="hidden" name="courseId" value={course.id} />;
  const dis = !editable;

  return (
    <>
      <BackLink href="/app/admin/cursos">Gestão de cursos</BackLink>
      <PageHeader
        eyebrow={`${course.code} · versão ${v.version} ${editable ? "(rascunho)" : "(publicada)"}`}
        title={course.title}
        actions={<><Badge tone={COURSE_STATUS[course.status].tone}>{COURSE_STATUS[course.status].label}</Badge>{course.status === "PUBLISHED" && <Link href={`/app/cursos/${course.id}`} className="btn-ghost btn-sm">Ver na biblioteca</Link>}</>}
      />
      <Flash ok={sp.ok} error={sp.error} />
      <nav className="mb-6 flex gap-1 overflow-x-auto rounded-xl bg-white p-1 shadow-card" aria-label="Seções do curso">
        {TABS.map(([t, l]) => (
          <Link key={t} href={`?aba=${t}`} aria-current={tab === t ? "page" : undefined} className={`whitespace-nowrap rounded-lg px-4 py-2 text-sm font-semibold no-underline ${tab === t ? "bg-navy-500 text-white" : "text-slate-600 hover:bg-slate-50"}`}>{l}</Link>
        ))}
      </nav>
      {!editable && tab !== "versoes" && (
        <div className="mb-5"><Notice tone="warn">A versão {v.version} está publicada e não pode ser alterada. Para modificar, crie uma nova versão na aba <Link href="?aba=versoes">Publicação e versões</Link>.</Notice></div>
      )}

      {tab === "dados" && (
        <div className="grid gap-6 lg:grid-cols-3">
          <form action={updateCourseAction} className="card h-fit space-y-4 p-6">
            {hidden}
            <h2 className="font-semibold">Identificação</h2>
            <div><label className="label">Código</label><input className="input bg-slate-50" value={course.code} disabled /></div>
            <div><label className="label" htmlFor="title">Título</label><input id="title" name="title" className="input" defaultValue={course.title} required /></div>
            <div><label className="label" htmlFor="category">Categoria</label><select id="category" name="category" className="input" defaultValue={course.category}>{[...new Set([...CATEGORIES, course.category])].map((c) => <option key={c}>{c}</option>)}</select></div>
            <div><label className="label" htmlFor="classification">Classificação</label><select id="classification" name="classification" className="input" defaultValue={course.classification}>{Object.entries(CLASSIFICATION_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="selfEnroll" defaultChecked={course.selfEnroll} className="h-4 w-4 accent-[#003B73]" /> Permitir autoinscrição pelo colaborador</label>
            <p className="text-xs text-slate-400">A classificação não implica atendimento automático a requisitos legais. A adequação de cada curso deve ser validada pelo responsável técnico.</p>
            <SubmitButton>Salvar identificação</SubmitButton>
          </form>

          <form action={updateVersionAction} className="card space-y-5 p-6 lg:col-span-2">
            {hidden}
            <fieldset disabled={dis} className="space-y-5">
              <h2 className="font-semibold">Ficha técnica da versão {v.version}</h2>
              <div className="grid gap-4 md:grid-cols-2">
                <div className="md:col-span-2"><label className="label" htmlFor="objective">Objetivo</label><textarea id="objective" name="objective" className="input min-h-[80px]" defaultValue={v.objective ?? ""} /></div>
                <div><label className="label" htmlFor="targetAudience">Público-alvo</label><textarea id="targetAudience" name="targetAudience" className="input" defaultValue={v.targetAudience ?? ""} /></div>
                <div><label className="label" htmlFor="prerequisites">Pré-requisitos</label><textarea id="prerequisites" name="prerequisites" className="input" defaultValue={v.prerequisites ?? ""} /></div>
                <div className="md:col-span-2"><label className="label" htmlFor="syllabus">Conteúdo programático (impresso no certificado)</label><textarea id="syllabus" name="syllabus" className="input min-h-[120px]" defaultValue={v.syllabus ?? ""} /></div>
                <div className="md:col-span-2"><label className="label" htmlFor="normativeReferences">Referências normativas</label><textarea id="normativeReferences" name="normativeReferences" className="input" defaultValue={v.normativeReferences ?? ""} placeholder="Ex.: NR-35 (redação vigente), procedimento interno PR-SSMA-012" /></div>
                <div><label className="label" htmlFor="workloadHours">Carga horária (h)</label><input id="workloadHours" name="workloadHours" className="input" inputMode="decimal" defaultValue={v.workloadHours?.toString() ?? ""} /><p className="mt-1 text-xs text-slate-400">Defina conforme norma/requisito aplicável — o sistema não presume valores.</p></div>
                <div><label className="label" htmlFor="modality">Modalidade</label><select id="modality" name="modality" className="input" defaultValue={v.modality}>{Object.entries(MODALITY_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></div>
                <div><label className="label" htmlFor="instructorName">Instrutor / responsável</label><input id="instructorName" name="instructorName" className="input" defaultValue={v.instructorName ?? ""} /></div>
                <div><label className="label" htmlFor="technicalResponsible">Responsável técnico (nome e registro)</label><input id="technicalResponsible" name="technicalResponsible" className="input" defaultValue={v.technicalResponsible ?? ""} placeholder="Ex.: Eng. Fulano — CREA 000000" /></div>
                <div><label className="label" htmlFor="validityMonths">Validade do certificado (meses)</label><input id="validityMonths" name="validityMonths" type="number" min={1} className="input" defaultValue={v.validityMonths ?? ""} /><p className="mt-1 text-xs text-slate-400">Em branco = sem validade.</p></div>
                <div><label className="label" htmlFor="reviewedAt">Data de revisão</label><input id="reviewedAt" name="reviewedAt" type="date" className="input" defaultValue={v.reviewedAt?.toISOString().slice(0, 10) ?? ""} /></div>
              </div>
              <h3 className="border-t border-slate-100 pt-4 font-semibold">Critérios de avaliação e aprovação</h3>
              <div className="grid gap-4 md:grid-cols-4">
                <div><label className="label" htmlFor="passingScore">Nota mínima (%)</label><input id="passingScore" name="passingScore" type="number" min={0} max={100} className="input" defaultValue={v.passingScore} /></div>
                <div><label className="label" htmlFor="maxAttempts">Tentativas</label><input id="maxAttempts" name="maxAttempts" type="number" min={1} max={20} className="input" defaultValue={v.maxAttempts} /></div>
                <div><label className="label" htmlFor="timeLimitMinutes">Tempo de prova (min)</label><input id="timeLimitMinutes" name="timeLimitMinutes" type="number" min={1} className="input" defaultValue={v.timeLimitMinutes ?? ""} /></div>
                <div><label className="label" htmlFor="questionsPerAttempt">Questões por tentativa</label><input id="questionsPerAttempt" name="questionsPerAttempt" type="number" min={1} className="input" defaultValue={v.questionsPerAttempt ?? ""} placeholder="todas" /></div>
              </div>
              <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" name="requiresAssessment" defaultChecked={v.requiresAssessment} className="h-4 w-4 accent-[#003B73]" /> Exige avaliação final</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="shuffleQuestions" defaultChecked={v.shuffleQuestions} className="h-4 w-4 accent-[#003B73]" /> Sortear questões</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="shuffleOptions" defaultChecked={v.shuffleOptions} className="h-4 w-4 accent-[#003B73]" /> Sortear alternativas</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="requiresPractical" defaultChecked={v.requiresPractical} className="h-4 w-4 accent-[#003B73]" /> Exige atividade prática registrada</label>
              </div>
              <div className="grid gap-4 md:grid-cols-2">
                <div><label className="label" htmlFor="practicalRequirements">Requisitos da prática</label><textarea id="practicalRequirements" name="practicalRequirements" className="input" defaultValue={v.practicalRequirements ?? ""} /></div>
                <div><label className="label" htmlFor="approvalCriteria">Critérios de aprovação (texto)</label><textarea id="approvalCriteria" name="approvalCriteria" className="input" defaultValue={v.approvalCriteria ?? ""} /></div>
                <div className="md:col-span-2"><label className="label" htmlFor="changeNotes">Notas de alteração desta versão</label><input id="changeNotes" name="changeNotes" className="input" defaultValue={v.changeNotes ?? ""} /></div>
              </div>
              {editable && <SubmitButton>Salvar ficha técnica</SubmitButton>}
            </fieldset>
          </form>
        </div>
      )}

      {tab === "conteudo" && (
        <div className="space-y-5">
          {v.modules.map((m, mi) => (
            <section key={m.id} className="card p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-semibold">Módulo {mi + 1} — {m.title}</h2>
                {editable && (
                  <div className="flex gap-1">
                    {(["up", "down"] as const).map((dir) => (
                      <form key={dir} action={moveAction}>{hidden}<input type="hidden" name="kind" value="module" /><input type="hidden" name="id" value={m.id} /><input type="hidden" name="dir" value={dir} /><button className="btn-ghost btn-sm" aria-label={dir === "up" ? "Mover módulo para cima" : "Mover módulo para baixo"}>{dir === "up" ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />}</button></form>
                    ))}
                    <form action={deleteModuleAction}>{hidden}<input type="hidden" name="moduleId" value={m.id} /><SubmitButton className="btn-danger btn-sm" confirm="Remover o módulo e todas as suas aulas?"><Trash2 className="h-3.5 w-3.5" /></SubmitButton></form>
                  </div>
                )}
              </div>
              <ul className="mt-3 divide-y divide-slate-100">
                {m.lessons.map((l) => {
                  const I = ICON[l.type];
                  const editing = sp.editar === l.id;
                  return (
                    <li key={l.id} className="py-3">
                      <div className="flex items-center gap-3">
                        <I className="h-4 w-4 text-leaf-600" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-medium text-navy-700">{l.title}</p>
                          <p className="text-xs text-slate-400">{TYPE_LABEL[l.type]}{l.asset && ` · ${l.asset.originalName}`}{l.type === "VIDEO" ? (l.durationSeconds ? ` · ${Math.round(l.durationSeconds / 60)} min` : "") : ` · estudo mínimo ${Math.round(l.minSeconds / 60)} min`}{l.type !== "TEXT" && !l.assetId && <span className="text-danger"> · sem arquivo</span>}</p>
                        </div>
                        {editable && (
                          <div className="flex gap-1">
                            {(["up", "down"] as const).map((dir) => (
                              <form key={dir} action={moveAction}>{hidden}<input type="hidden" name="kind" value="lesson" /><input type="hidden" name="id" value={l.id} /><input type="hidden" name="dir" value={dir} /><button className="btn-ghost btn-sm" aria-label={dir === "up" ? "Mover aula para cima" : "Mover aula para baixo"}>{dir === "up" ? <ArrowUp className="h-3.5 w-3.5" /> : <ArrowDown className="h-3.5 w-3.5" />}</button></form>
                            ))}
                            <Link href={editing ? "?aba=conteudo" : `?aba=conteudo&editar=${l.id}`} className="btn-ghost btn-sm">{editing ? "Fechar" : "Editar"}</Link>
                            <form action={deleteLessonAction}>{hidden}<input type="hidden" name="lessonId" value={l.id} /><SubmitButton className="btn-danger btn-sm" confirm="Remover esta aula?"><Trash2 className="h-3.5 w-3.5" /></SubmitButton></form>
                          </div>
                        )}
                      </div>
                      {editing && editable && <LessonForm courseId={course.id} moduleId={m.id} lesson={l} />}
                    </li>
                  );
                })}
              </ul>
              {editable && (
                <details className="mt-3 rounded-xl bg-slate-50 p-4">
                  <summary className="cursor-pointer text-sm font-semibold text-navy-600">+ Adicionar aula</summary>
                  <LessonForm courseId={course.id} moduleId={m.id} />
                </details>
              )}
            </section>
          ))}
          {editable && (
            <form action={addModuleAction} className="card flex flex-col gap-3 p-5 sm:flex-row sm:items-end">
              {hidden}
              <div className="flex-1"><label className="label" htmlFor="mtitle">Novo módulo</label><input id="mtitle" name="title" className="input" placeholder="Ex.: Identificação de perigos" required /></div>
              <SubmitButton>Adicionar módulo</SubmitButton>
            </form>
          )}
        </div>
      )}

      {tab === "avaliacao" && (
        <div className="grid gap-6 lg:grid-cols-[1fr_420px]">
          <div className="space-y-3">
            <p className="text-sm text-slate-500">Banco de questões: {v.questions.filter((q) => q.active).length} ativas · {v.questionsPerAttempt ? `${v.questionsPerAttempt} sorteadas por tentativa` : "todas aplicadas"} · nota mínima {v.passingScore}% · {v.maxAttempts} tentativa(s)</p>
            {v.questions.length === 0 && <Notice>Nenhuma questão cadastrada.</Notice>}
            {v.questions.map((q, i) => (
              <div key={q.id} className={`card p-4 ${q.active ? "" : "opacity-60"}`}>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-bold uppercase text-slate-400">#{i + 1} · {q.type === "TRUE_FALSE" ? "Verdadeiro/Falso" : q.type === "SITUATIONAL" ? "Situacional" : "Múltipla escolha"}{!q.active && " · inativa"}</p>
                    {q.scenario && <p className="mt-1 text-xs italic text-slate-500">{q.scenario}</p>}
                    <p className="mt-1 text-sm font-medium text-navy-700">{q.statement}</p>
                    <ul className="mt-2 space-y-0.5 text-sm">{q.options.map((o) => <li key={o.id} className={o.isCorrect ? "font-semibold text-leaf-700" : "text-slate-500"}>{o.isCorrect ? "✓" : "○"} {o.text}</li>)}</ul>
                    {q.explanation && <p className="mt-2 text-xs text-slate-400">Feedback: {q.explanation}</p>}
                  </div>
                  {editable && (
                    <div className="flex shrink-0 gap-1">
                      <form action={toggleQuestionAction}>{hidden}<input type="hidden" name="questionId" value={q.id} /><button className="btn-ghost btn-sm">{q.active ? "Desativar" : "Ativar"}</button></form>
                      <form action={toggleQuestionAction}>{hidden}<input type="hidden" name="questionId" value={q.id} /><input type="hidden" name="op" value="delete" /><SubmitButton className="btn-danger btn-sm" confirm="Excluir esta questão?"><Trash2 className="h-3.5 w-3.5" /></SubmitButton></form>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
          {editable && (
            <form action={saveQuestionAction} className="card h-fit space-y-3 p-5">
              {hidden}
              <h2 className="font-semibold">Nova questão</h2>
              <div><label className="label" htmlFor="qtype">Tipo</label><select id="qtype" name="type" className="input"><option value="MULTIPLE_CHOICE">Múltipla escolha</option><option value="SITUATIONAL">Situacional (com cenário)</option><option value="TRUE_FALSE">Verdadeiro ou falso</option></select></div>
              <div><label className="label" htmlFor="scenario">Cenário (questões situacionais)</label><textarea id="scenario" name="scenario" className="input" /></div>
              <div><label className="label" htmlFor="statement">Enunciado</label><textarea id="statement" name="statement" className="input" required /></div>
              <fieldset>
                <legend className="label">Alternativas (marque a correta)</legend>
                <p className="mb-2 text-xs text-slate-400">Para Verdadeiro/Falso, marque 1ª = Verdadeiro ou 2ª = Falso (textos ignorados).</p>
                {[0, 1, 2, 3, 4].map((i) => (
                  <div key={i} className="mb-2 flex items-center gap-2">
                    <input type="radio" name="correct" value={i} defaultChecked={i === 0} aria-label={`Alternativa ${i + 1} correta`} className="h-4 w-4 accent-[#78BE20]" />
                    <input name={`opt${i}`} className="input" placeholder={`Alternativa ${i + 1}${i > 1 ? " (opcional)" : ""}`} aria-label={`Texto da alternativa ${i + 1}`} />
                  </div>
                ))}
              </fieldset>
              <div><label className="label" htmlFor="explanation">Feedback de aprendizagem</label><textarea id="explanation" name="explanation" className="input" /></div>
              <SubmitButton>Adicionar questão</SubmitButton>
            </form>
          )}
        </div>
      )}

      {tab === "versoes" && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="card space-y-4 p-6">
            <h2 className="font-semibold">Ações</h2>
            {editable ? (
              <form action={publishAction} className="space-y-2">{hidden}<p className="text-sm text-slate-500">Publicar a versão {v.version} a torna disponível na biblioteca. A versão publicada anterior é arquivada; matrículas em andamento permanecem na versão em que foram iniciadas.</p><SubmitButton className="btn-accent" confirm={`Publicar a versão ${v.version}? Após publicada ela não poderá ser editada.`}>Publicar versão {v.version}</SubmitButton></form>
            ) : (
              <form action={newVersionAction}>{hidden}<SubmitButton>Criar nova versão (v{v.version + 1})</SubmitButton></form>
            )}
            <div className="flex flex-wrap gap-2 border-t border-slate-100 pt-4">
              <form action={duplicateCourseAction}>{hidden}<SubmitButton className="btn-ghost btn-sm">Duplicar curso</SubmitButton></form>
              {course.status === "PUBLISHED" && <form action={setCourseStatusAction}>{hidden}<input type="hidden" name="status" value="DRAFT" /><SubmitButton className="btn-ghost btn-sm" confirm="Ocultar o curso da biblioteca?">Despublicar</SubmitButton></form>}
              {course.status !== "PUBLISHED" && course.versions.some((x) => x.status === "PUBLISHED") && <form action={setCourseStatusAction}>{hidden}<input type="hidden" name="status" value="PUBLISHED" /><SubmitButton className="btn-ghost btn-sm">Republicar</SubmitButton></form>}
              {course.status !== "ARCHIVED" && <form action={setCourseStatusAction}>{hidden}<input type="hidden" name="status" value="ARCHIVED" /><SubmitButton className="btn-danger btn-sm" confirm="Arquivar o curso? Ele deixa de aparecer na biblioteca.">Arquivar</SubmitButton></form>}
            </div>
          </div>
          <div className="card p-6">
            <h2 className="mb-3 font-semibold">Histórico de versões</h2>
            <ol className="space-y-3">
              {course.versions.map((x) => (
                <li key={x.id} className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3 text-sm last:border-0">
                  <div>
                    <p className="font-semibold text-navy-700">Versão {x.version}</p>
                    <p className="text-xs text-slate-500">Criada {fmtDateTime(x.createdAt)}{x.publishedAt && ` · publicada ${fmtDate(x.publishedAt)}`} · {x._count.enrollments} matrícula(s)</p>
                    {x.changeNotes && <p className="text-xs text-slate-400">{x.changeNotes}</p>}
                  </div>
                  <Badge tone={COURSE_STATUS[x.status].tone}>{x.status === "ARCHIVED" ? "Substituída" : COURSE_STATUS[x.status].label}</Badge>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </>
  );
}

function LessonForm({ courseId, moduleId, lesson }: { courseId: string; moduleId: string; lesson?: { id: string; title: string; type: "VIDEO" | "PDF" | "TEXT"; body: string | null; assetId: string | null; captionsAssetId: string | null; minSeconds: number; durationSeconds: number | null } }) {
  const direct = storageDriverName() === "supabase";
  return (
    <form action={saveLessonAction} className="mt-3 grid gap-3 md:grid-cols-2">
      <input type="hidden" name="courseId" value={courseId} />
      <input type="hidden" name="moduleId" value={moduleId} />
      {lesson && <input type="hidden" name="lessonId" value={lesson.id} />}
      <div><label className="label">Título da aula</label><input name="title" className="input" defaultValue={lesson?.title} required /></div>
      <div><label className="label">Tipo</label><select name="type" className="input" defaultValue={lesson?.type ?? "VIDEO"}><option value="VIDEO">Vídeo (MP4/WebM)</option><option value="PDF">PDF / apresentação exportada em PDF</option><option value="TEXT">Texto</option></select></div>
      <Uploader name="assetId" label="Arquivo da aula (vídeo ou PDF)" accept="video/mp4,video/webm,application/pdf" current={lesson?.assetId} durationName="durationSeconds" direct={direct} />
      <Uploader name="captionsAssetId" label="Legendas (.vtt, opcional)" accept=".vtt,text/vtt" current={lesson?.captionsAssetId} direct={direct} />
      <div className="md:col-span-2"><label className="label">Texto da aula / material complementar (markdown simples: ## título, **negrito**, - lista)</label><textarea name="body" className="input min-h-[140px] font-mono text-xs" defaultValue={lesson?.body ?? ""} /></div>
      <div><label className="label">Tempo mínimo de estudo (min) — PDF/texto</label><input name="minMinutes" type="number" min={0} max={600} className="input" defaultValue={lesson ? Math.round(lesson.minSeconds / 60) : 2} /></div>
      <div className="flex items-end"><SubmitButton>{lesson ? "Salvar aula" : "Adicionar aula"}</SubmitButton></div>
    </form>
  );
}
