import { CheckCircle2, ShieldAlert, XCircle, Clock } from "lucide-react";
import { db } from "@/lib/db";
import { fmtDate, fmtDateTime, fmtHours, maskPublicName } from "@/lib/domain/format";
import { certDisplayStatus, MODALITY_LABEL } from "@/lib/labels";
import { rateLimit } from "@/lib/rate-limit";
import { clientInfo } from "@/lib/auth";
import { ValidateShell } from "@/components/public-shell";

export const metadata = { title: "Resultado da validação", robots: { index: false } };
export const dynamic = "force-dynamic";

const STATUS = {
  VALID: { title: "Certificado válido", icon: CheckCircle2, cls: "bg-leaf-50 text-leaf-700 ring-leaf-200" },
  EXPIRED: { title: "Certificado expirado", icon: Clock, cls: "bg-warn-50 text-warn ring-amber-200" },
  CANCELLED: { title: "Certificado cancelado", icon: XCircle, cls: "bg-danger-50 text-danger ring-red-200" },
  REPLACED: { title: "Certificado substituído", icon: ShieldAlert, cls: "bg-slate-100 text-slate-700 ring-slate-200" },
} as const;

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const { ip } = await clientInfo();
  const allowed = rateLimit(`validate:${ip}`, 60, 60_000);
  const cert = allowed
    ? await db.certificate.findUnique({
        where: { code: decodeURIComponent(code).toUpperCase() },
        include: { organization: { select: { name: true } }, replacedBy: { select: { code: true } }, signatures: { select: { signerRole: true, status: true, signedAt: true, provider: true } } },
      })
    : null;

  if (!cert) {
    return (
      <ValidateShell>
        <div className="card p-8 text-center">
          <XCircle className="mx-auto h-12 w-12 text-danger" />
          <h1 className="mt-3 text-xl font-bold">{allowed ? "Certificado não encontrado" : "Muitas consultas"}</h1>
          <p className="mt-2 text-sm text-slate-500">{allowed ? <>Nenhum certificado com o código <span className="font-mono">{decodeURIComponent(code)}</span> foi emitido por esta plataforma.</> : "Aguarde um minuto e tente novamente."}</p>
        </div>
      </ValidateShell>
    );
  }
  const st = certDisplayStatus(cert);
  const S = STATUS[st];
  const rows: [string, React.ReactNode][] = [
    ["Código", <span key="c" className="font-mono">{cert.code}</span>],
    ["Participante", maskPublicName(cert.holderName)],
    ["Treinamento", `${cert.courseTitle} (${cert.courseCode} · v${cert.courseVersion})`],
    ["Carga horária", fmtHours(cert.workloadHours)],
    ["Modalidade", MODALITY_LABEL[cert.modality]],
    ["Conclusão", fmtDate(cert.completedAt)],
    ["Emissão", fmtDateTime(cert.issuedAt)],
    ["Validade", cert.validUntil ? fmtDate(cert.validUntil) : "Sem prazo de validade definido"],
    ["Emitido por", cert.organization.name],
    ["Hash SHA-256 do PDF", <span key="h" className="break-all font-mono text-xs">{cert.pdfSha256}</span>],
  ];
  return (
    <ValidateShell>
      <div className={`mb-6 flex items-center gap-3 rounded-2xl px-5 py-4 ring-1 ${S.cls}`}>
        <S.icon className="h-8 w-8 shrink-0" />
        <div>
          <p className="text-lg font-bold">{S.title}</p>
          {cert.statusReason && st !== "VALID" && <p className="text-sm">{cert.statusReason}</p>}
          {cert.replacedBy && <p className="text-sm">Versão vigente: <a href={`/validar/${cert.replacedBy.code}`} className="font-mono">{cert.replacedBy.code}</a></p>}
        </div>
      </div>
      <div className="card overflow-hidden">
        <dl className="divide-y divide-slate-100">
          {rows.map(([k, v]) => (
            <div key={k} className="grid gap-1 px-5 py-3 sm:grid-cols-[200px_1fr]">
              <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">{k}</dt>
              <dd className="text-sm text-navy-700">{v}</dd>
            </div>
          ))}
          <div className="grid gap-1 px-5 py-3 sm:grid-cols-[200px_1fr]">
            <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">Registros de aceite</dt>
            <dd className="space-y-1 text-sm">
              {cert.signatures.map((s) => (
                <p key={s.signerRole}>
                  {s.signerRole === "PARTICIPANTE" ? "Participante" : s.signerRole === "RESPONSAVEL" ? "Responsável técnico" : "Instrutor"}:{" "}
                  {s.status === "SIGNED" ? <span className="text-leaf-700">aceite registrado em {fmtDateTime(s.signedAt)}</span> : <span className="text-slate-500">pendente</span>}
                </p>
              ))}
              <p className="text-xs text-slate-400">Aceite eletrônico simples registrado na plataforma, com evidências de autenticação. Não se trata de assinatura digital ICP-Brasil.</p>
            </dd>
          </div>
        </dl>
      </div>
      <p className="mt-4 text-xs text-slate-400">Por proteção de dados pessoais (LGPD), o nome é exibido parcialmente e nenhum documento de identificação é apresentado nesta página.</p>
    </ValidateShell>
  );
}
