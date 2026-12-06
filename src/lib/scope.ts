import type { Prisma } from "@prisma/client";
import type { OrgContext } from "./auth";

/**
 * Escopo de visibilidade de colaboradores (isolamento multiempresa + contrato).
 * - Sempre restrito à organização ativa.
 * - Gestor com contrato vinculado enxerga somente os colaboradores daquele contrato.
 * - Colaborador enxerga apenas a si mesmo.
 */
export function memberScope(ctx: Pick<OrgContext, "orgId" | "role" | "member" | "user">): Prisma.MemberWhereInput {
  const base: Prisma.MemberWhereInput = { organizationId: ctx.orgId };
  if (ctx.user.isSuperAdmin) return base;
  switch (ctx.role) {
    case "SSMA_ADMIN":
    case "AUDITOR":
    case "INSTRUCTOR":
      return base;
    case "MANAGER":
      return ctx.member?.contractId ? { ...base, contractId: ctx.member.contractId } : { ...base, id: ctx.member?.id ?? "__none__" };
    default:
      return { ...base, id: ctx.member?.id ?? "__none__" };
  }
}
