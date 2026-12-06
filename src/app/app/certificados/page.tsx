import Link from "next/link";
import { Award, Download, ExternalLink, PenLine } from "lucide-react";
import type { Prisma } from "@prisma/client";
import { requireOrg } from "@/lib/auth";
import { db } from "@/lib/db";
import { memberScope } from "@/lib/scope";
import { signAcceptAction } from "@/lib/actions/learning";
import { cancelCertificateAction, reissueCertificateAction } from "@/lib/actions/certificates";
import { Badge, EmptyState, Flash, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { CERT_STATUS, certDisplayStatus } from "@/lib/labels";
import { fmtDate, fmtDateTime, fmtHours } from "@/lib/domain/format";

export const metadata = { title: "Certificados" };

export default async function Page({ searchParams }: { searchParams: Promise<{ ok?: string; error?: string; q?: string; status?: string; todos?: string }> }) {
  const ctx = await requireOrg();
  const sp = await searchParams;
  const viewAll = ctx.can("certificates.view_all") && sp.todos !== "0";
  const now = new Date();
  const where: Prisma.CertificateWhereInput = {
    organizationId: ctx.orgId,
    enrollment: viewAll ? { member: memberScope(ctx) } : { memberId: ctx.member?.id ?? "__none__" },
    ...(sp.q && { OR: [{ code: { contains: sp.q, mode: "insensitive" } }, { holderName: { contains: sp.q, mode: "insensitive" } }, { courseTitle: { contains: sp.q, mode: "insensitive" } }] }),
    ...(sp.status === "VALID" && { status: "VALID", OR: [{ validUntil: null }, { validUntil: { gte: now } }] }),
    ...(sp.status === "EXPIRED" && { status: "VALID", validUntil: { lt: now } }),
    ...((sp.status === "CANCELLED" || sp.status === "REPLACED") && { status: sp.status }),
  };
  const certs = await db.certificate.findMany({ where, include: { signatures: true, events: { orderBy: { createdAt: "desc" }, take: 5 } }, orderBy: { issuedAt: "desc" }, take: 300 });
  const manage = ctx.can("certificates.manage");

  return (
    <>
      <Flash ok={sp.ok} error={sp.error} />
      <PageHeader
        title={viewAll ? "Certificados" : "Meus certificados"}
        subtitle="Documentos emitidos automaticamente após o cumprimento dos critérios de cada curso. Certificados emitidos não são alterados: correções geram substituição rastreável."
        actions={ctx.can("certificates.view_all") && ctx.member && (
          <Link className="btn-ghost btn-sm" href={viewAll ? "?todos=0" : "?"}>{viewAll ? "Ver apenas os meus" : "Ver todos"}</Link>
        )}
      />
      {viewAll && (
        <form className="mb-5 flex flex-col gap-3 sm:flex-row">
          <label htmlFor="q" className="sr-only">Buscar</label>
          <input id="q" name="q" defaultValue={sp.q} placeholder="Código, nome ou curso" className="input" />
          <label htmlFor="status" className="sr-only">Situação</label>
          <select id="status" name="status" defaultValue={sp.status ?? ""} className="input sm:w-56">
            <option value="">Todas as situações</option>
            <option value="VALID">Válidos</option><option value="EXPIRED">Expirados</option><option value="CANCELLED">Cancelados</option><option value="REPLACED">Substituídos</option>
          </select>
          <button className="btn-primary">Filtrar</button>
        </form>
      )}
      {certs.length === 0 ? (
        <EmptyState icon={Award} title="Nenhum certificado" text="Conclua um treinamento para receber seu certificado." />
      ) : (
        <div className="space-y-3">
          {certs.map((c) => {
            const st = CERT_STATUS[certDisplayStatus(c, now)];
            const mySig = c.signatures.find((s) => s.status === "PENDING" && (s.signerUserId === ctx.user.id || (s.signerRole === "RESPONSAVEL" && manage)));
            return (
              <div key={c.id} className="card p-5">
                <div className="flex flex-col gap-3 md:flex-row md:items-start md:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs font-bold text-navy-500">{c.code}</span><Badge tone={st.tone}>{st.label}</Badge></div>
                    <p className="mt-1 font-semibold text-navy-700">{c.courseTitle}</p>
                    <p className="text-sm text-slate-500">{viewAll && <>{c.holderName} · </>}{fmtHours(c.workloadHours)} · concluído em {fmtDate(c.completedAt)} · {c.validUntil ? `válido até ${fmtDate(c.validUntil)}` : "sem validade definida"}</p>
                    {c.statusReason && c.status !== "VALID" && <p className="mt-1 text-xs text-danger">{c.statusReason}</p>}
                    <p className="mt-2 text-xs text-slate-400">Aceites: {c.signatures.map((s) => `${s.signerRole.toLowerCase()} ${s.status === "SIGNED" ? `✓ ${fmtDateTime(s.signedAt)}` : "pendente"}`).join(" · ")}</p>
                  </div>
                  <div className="flex shrink-0 flex-wrap gap-2">
                    <a className="btn-primary btn-sm" href={`/api/certificates/${c.id}/pdf`} target="_blank" rel="noreferrer"><Download className="h-4 w-4" /> PDF</a>
                    <Link className="btn-ghost btn-sm" href={`/validar/${c.code}`} target="_blank"><ExternalLink className="h-4 w-4" /> Validação</Link>
                    {mySig && c.status === "VALID" && (
                      <form action={signAcceptAction}><input type="hidden" name="signatureId" value={mySig.id} /><SubmitButton className="btn-accent btn-sm" confirm="Confirmar o aceite eletrônico deste certificado? Serão registrados data, hora, IP e sessão autenticada."><PenLine className="h-4 w-4" /> Registrar aceite</SubmitButton></form>
                    )}
                  </div>
                </div>
                {manage && c.status === "VALID" && (
                  <details className="mt-3 border-t border-slate-100 pt-3">
                    <summary className="cursor-pointer text-xs font-semibold text-slate-500">Gerenciar (cancelar / substituir)</summary>
                    <div className="mt-3 grid gap-4 md:grid-cols-2">
                      <form action={cancelCertificateAction} className="space-y-2">
                        <input type="hidden" name="id" value={c.id} />
                        <label className="label" htmlFor={`r-${c.id}`}>Motivo do cancelamento</label>
                        <input id={`r-${c.id}`} name="reason" className="input" required minLength={5} />
                        <SubmitButton className="btn-danger btn-sm" confirm="Cancelar este certificado? A operação é irreversível e ficará registrada.">Cancelar certificado</SubmitButton>
                      </form>
                      <form action={reissueCertificateAction} className="space-y-2">
                        <input type="hidden" name="id" value={c.id} />
                        <label className="label" htmlFor={`n-${c.id}`}>Nome correto do participante</label>
                        <input id={`n-${c.id}`} name="holderName" defaultValue={c.holderName} className="input" required />
                        <label className="label" htmlFor={`m-${c.id}`}>Motivo da substituição</label>
                        <input id={`m-${c.id}`} name="reason" className="input" required minLength={5} />
                        <SubmitButton className="btn-ghost btn-sm" confirm="Emitir novo certificado em substituição? O atual ficará como SUBSTITUÍDO.">Emitir substituto</SubmitButton>
                      </form>
                    </div>
                    <p className="mt-3 text-xs text-slate-400">Histórico: {c.events.map((ev) => `${ev.type} ${fmtDateTime(ev.createdAt)}`).join(" · ")}</p>
                  </details>
                )}
              </div>
            );
          })}
        </div>
      )}
    </>
  );
}
