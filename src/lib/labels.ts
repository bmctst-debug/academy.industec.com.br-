import type { CourseClassification, CourseStatus, EnrollmentStatus, Modality, CertificateStatus } from "@prisma/client";

export const CLASSIFICATION_LABEL: Record<CourseClassification, string> = {
  INFORMATIVO: "Informativo",
  CONSCIENTIZACAO: "Conscientização",
  CAPACITACAO_INTERNA: "Capacitação interna",
  REGULAMENTAR: "Treinamento regulamentar",
  TEORICO: "Treinamento teórico",
  PRATICO: "Treinamento prático",
  RECICLAGEM: "Reciclagem",
  ESPECIFICO_CLIENTE: "Específico do cliente",
};

export const COURSE_STATUS: Record<CourseStatus, { label: string; tone: "green" | "gray" | "amber" }> = {
  DRAFT: { label: "Rascunho", tone: "amber" },
  PUBLISHED: { label: "Publicado", tone: "green" },
  ARCHIVED: { label: "Arquivado", tone: "gray" },
};

export const ENROLLMENT_STATUS: Record<EnrollmentStatus, { label: string; tone: "green" | "blue" | "gray" | "amber" | "red" }> = {
  ASSIGNED: { label: "Não iniciado", tone: "gray" },
  IN_PROGRESS: { label: "Em andamento", tone: "blue" },
  AWAITING_PRACTICAL: { label: "Aguardando prática", tone: "amber" },
  COMPLETED: { label: "Concluído", tone: "green" },
  FAILED: { label: "Reprovado", tone: "red" },
  CANCELLED: { label: "Cancelado", tone: "gray" },
};

export const CERT_STATUS: Record<CertificateStatus | "EXPIRED", { label: string; tone: "green" | "gray" | "amber" | "red" }> = {
  VALID: { label: "Válido", tone: "green" },
  CANCELLED: { label: "Cancelado", tone: "red" },
  REPLACED: { label: "Substituído", tone: "gray" },
  EXPIRED: { label: "Expirado", tone: "amber" },
};

export const MODALITY_LABEL: Record<Modality, string> = { EAD: "EAD", PRESENCIAL: "Presencial", SEMIPRESENCIAL: "Semipresencial" };

export function certDisplayStatus(c: { status: CertificateStatus; validUntil: Date | null }, now = new Date()): CertificateStatus | "EXPIRED" {
  if (c.status === "VALID" && c.validUntil && c.validUntil < now) return "EXPIRED";
  return c.status;
}

export const CATEGORIES = ["Segurança do Trabalho", "SSMA Industrial", "Meio Ambiente", "Qualidade", "Saúde Ocupacional", "Liderança e Cultura", "Específico do Cliente"];
