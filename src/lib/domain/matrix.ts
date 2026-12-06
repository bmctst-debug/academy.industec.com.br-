import { addMonths } from "./format";

export type MatrixStatus = "CONFORME" | "A_VENCER" | "VENCIDO" | "EM_ANDAMENTO" | "PENDENTE";

export const MATRIX_LABEL: Record<MatrixStatus, string> = {
  CONFORME: "Conforme",
  A_VENCER: "Próximo do vencimento",
  VENCIDO: "Vencido",
  EM_ANDAMENTO: "Em andamento",
  PENDENTE: "Pendente",
};

export const EXPIRING_WINDOW_DAYS = 30;

export type CertLite = { completedAt: Date; validUntil: Date | null; status: "VALID" | "CANCELLED" | "REPLACED" };

/**
 * Data efetiva de vencimento: a mais restritiva entre a validade do certificado
 * e a periodicidade definida no requisito da matriz (quando houver).
 */
export function effectiveExpiry(cert: CertLite, periodicityMonths: number | null): Date | null {
  const candidates: Date[] = [];
  if (cert.validUntil) candidates.push(cert.validUntil);
  if (periodicityMonths) candidates.push(addMonths(cert.completedAt, periodicityMonths));
  if (!candidates.length) return null;
  return new Date(Math.min(...candidates.map((d) => d.getTime())));
}

export function requirementStatus(
  certs: CertLite[],
  periodicityMonths: number | null,
  hasOpenEnrollment: boolean,
  now = new Date(),
): { status: MatrixStatus; expiresAt: Date | null; completedAt: Date | null } {
  const valid = certs.filter((c) => c.status === "VALID");
  if (!valid.length) return { status: hasOpenEnrollment ? "EM_ANDAMENTO" : "PENDENTE", expiresAt: null, completedAt: null };
  // Considera o certificado mais recente
  const latest = valid.reduce((a, b) => (a.completedAt > b.completedAt ? a : b));
  const expiresAt = effectiveExpiry(latest, periodicityMonths);
  if (!expiresAt) return { status: "CONFORME", expiresAt: null, completedAt: latest.completedAt };
  // Vencido continua vencido mesmo com reciclagem em andamento (não conforme até concluir)
  if (expiresAt.getTime() < now.getTime()) return { status: "VENCIDO", expiresAt, completedAt: latest.completedAt };
  const days = (expiresAt.getTime() - now.getTime()) / 86_400_000;
  return { status: days <= EXPIRING_WINDOW_DAYS ? "A_VENCER" : "CONFORME", expiresAt, completedAt: latest.completedAt };
}

/** Taxa de conformidade = itens obrigatórios conformes (inclui "a vencer") / total obrigatório. */
export function complianceRate(statuses: MatrixStatus[]): number | null {
  if (!statuses.length) return null;
  const ok = statuses.filter((s) => s === "CONFORME" || s === "A_VENCER").length;
  return Math.round((ok / statuses.length) * 1000) / 10;
}
