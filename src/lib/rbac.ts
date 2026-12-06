import type { Role } from "@prisma/client";

export const PERMISSIONS = [
  "org.manage",          // cadastro de empresas (superadmin)
  "users.manage",        // usuários e vínculos
  "structure.manage",    // contratos, projetos, áreas, funções
  "courses.manage",      // CMS de cursos, conteúdos e avaliações
  "courses.view_all",    // ver cursos em rascunho / arquivados
  "enrollments.assign",  // atribuir treinamentos, liberar tentativas
  "practical.record",    // registrar atividades práticas
  "certificates.manage", // cancelar / emitir segunda via
  "certificates.view_all",
  "matrix.manage",
  "matrix.view",
  "dashboard.view",
  "reports.export",
  "audit.view",
  "learn",               // realizar cursos
] as const;

export type Permission = (typeof PERMISSIONS)[number];

const ALL_BUT_ORG = PERMISSIONS.filter((p) => p !== "org.manage");

export const ROLE_PERMISSIONS: Record<Role, readonly Permission[]> = {
  SSMA_ADMIN: ALL_BUT_ORG,
  MANAGER: ["dashboard.view", "matrix.view", "certificates.view_all", "reports.export", "learn"],
  INSTRUCTOR: ["courses.manage", "courses.view_all", "enrollments.assign", "practical.record", "dashboard.view", "certificates.view_all", "learn"],
  EMPLOYEE: ["learn"],
  AUDITOR: ["dashboard.view", "matrix.view", "certificates.view_all", "reports.export", "audit.view", "courses.view_all"],
};

export const ROLE_LABEL: Record<Role, string> = {
  SSMA_ADMIN: "Administrador de SSMA",
  MANAGER: "Gestor de contrato/projeto",
  INSTRUCTOR: "Instrutor",
  EMPLOYEE: "Colaborador",
  AUDITOR: "Auditor",
};

export function can(role: Role | null, isSuperAdmin: boolean, perm: Permission): boolean {
  if (isSuperAdmin) return true;
  if (!role) return false;
  return ROLE_PERMISSIONS[role].includes(perm);
}
