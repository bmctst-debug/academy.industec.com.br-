import { notFound } from "next/navigation";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { anonymizeUserAction, sendResetLinkAction, updateMemberAction } from "@/lib/actions/admin";
import { BackLink, Badge, Flash, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { MemberFields, loadStructure } from "@/components/member-fields";
import { ENROLLMENT_STATUS } from "@/lib/labels";
import { fmtDate, maskCpfLast4 } from "@/lib/domain/format";

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ ok?: string; error?: string }> }) {
  const ctx = await requireOrg("users.manage");
  const { id } = await params;
  const sp = await searchParams;
  const m = await db.member.findFirst({
    where: { id, organizationId: ctx.orgId },
    include: { user: true, enrollments: { include: { version: { include: { course: true } } }, orderBy: { createdAt: "desc" } } },
  });
  if (!m) notFound();
  const o = await loadStructure(db, ctx.orgId);
  const hidden = <input type="hidden" name="memberId" value={m.id} />;
  return (
    <>
      <BackLink href="/app/admin/usuarios">Usuários</BackLink>
      <PageHeader title={m.user.name} subtitle={`${m.user.email}${m.cpfLast4 ? ` · CPF ${maskCpfLast4(m.cpfLast4)}` : ""}`} actions={<a className="btn-ghost btn-sm" href={`/api/reports/historico?membro=${m.id}&formato=pdf`}>Histórico individual (PDF)</a>} />
      <Flash ok={sp.ok} error={sp.error} />
      <div className="grid gap-6 lg:grid-cols-3">
        <form action={updateMemberAction} className="card grid gap-4 p-6 md:grid-cols-2 lg:col-span-2">
          {hidden}
          <div><label className="label" htmlFor="name">Nome completo</label><input id="name" name="name" defaultValue={m.user.name} className="input" required /></div>
          <div><label className="label" htmlFor="cpf">Novo CPF (deixe em branco para manter)</label><input id="cpf" name="cpf" className="input" inputMode="numeric" /></div>
          <MemberFields o={o} d={m} />
          <label className="flex items-center gap-2 text-sm md:col-span-2"><input type="checkbox" name="active" defaultChecked={m.active} className="h-4 w-4 accent-[#003B73]" /> Vínculo ativo</label>
          <div className="md:col-span-2"><SubmitButton>Salvar</SubmitButton></div>
        </form>
        <div className="space-y-4">
          <form action={sendResetLinkAction} className="card space-y-2 p-5">{hidden}<h2 className="font-semibold">Acesso</h2><p className="text-sm text-slate-500">Envia link de redefinição de senha e remove bloqueio por tentativas.</p><SubmitButton className="btn-ghost btn-sm">Enviar link de senha</SubmitButton></form>
          <form action={anonymizeUserAction} className="card space-y-2 border-l-4 border-l-danger p-5">{hidden}<h2 className="font-semibold">LGPD — anonimização</h2><p className="text-sm text-slate-500">Remove nome, e-mail, CPF e matrícula do titular. Certificados já emitidos são preservados por obrigação legal de guarda.</p><SubmitButton className="btn-danger btn-sm" confirm="Anonimizar este titular? A operação é irreversível.">Anonimizar titular</SubmitButton></form>
        </div>
      </div>
      <h2 className="mb-3 mt-8 font-semibold">Treinamentos</h2>
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Curso</th><th>Situação</th><th>Início</th><th>Conclusão</th></tr></thead>
          <tbody>
            {m.enrollments.map((e) => (<tr key={e.id}><td>{e.version.course.code} — {e.version.course.title} (v{e.version.version})</td><td><Badge tone={ENROLLMENT_STATUS[e.status].tone}>{ENROLLMENT_STATUS[e.status].label}</Badge></td><td>{fmtDate(e.startedAt)}</td><td>{fmtDate(e.completedAt)}</td></tr>))}
            {!m.enrollments.length && <tr><td colSpan={4} className="text-slate-400">Nenhum treinamento.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
