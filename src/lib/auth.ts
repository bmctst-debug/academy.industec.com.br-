import "server-only";
import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Member, Role, User } from "@prisma/client";
import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import { can, type Permission } from "./rbac";
import { env } from "./env";

export const SESSION_COOKIE = "isa_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12h absoluto
const IDLE_TIMEOUT_MS = 2 * 60 * 60 * 1000; // 2h de inatividade
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

export async function hashPassword(pw: string) {
  return bcrypt.hash(pw, 12);
}
export async function verifyPassword(pw: string, hash: string) {
  return bcrypt.compare(pw, hash);
}

/** Política de senha: mínimo 10 caracteres, com letras e números. */
export function passwordPolicyError(pw: string): string | null {
  if (pw.length < 10) return "A senha deve ter pelo menos 10 caracteres.";
  if (!/[A-Za-z]/.test(pw) || !/\d/.test(pw)) return "A senha deve conter letras e números.";
  return null;
}

export async function clientInfo() {
  const h = await headers();
  const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "").trim() || null;
  return { ip, userAgent: h.get("user-agent")?.slice(0, 300) ?? null };
}

export async function createSession(userId: string, activeOrgId: string | null) {
  const token = randomToken(32);
  const { ip, userAgent } = await clientInfo();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.session.create({ data: { tokenHash: sha256(token), userId, activeOrgId, ip, userAgent, expiresAt } });
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: "lax",
    path: "/",
    expires: expiresAt,
  });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.delete(SESSION_COOKIE);
}

export type AuthContext = {
  user: Pick<User, "id" | "email" | "name" | "isSuperAdmin" | "mustChangePassword" | "privacyAcceptedAt">;
  sessionId: string;
  orgId: string | null;
  orgName: string | null;
  orgIsDemo: boolean;
  member: (Member & { role: Role }) | null;
  role: Role | null;
  can: (p: Permission) => boolean;
};

/** Contexto da requisição atual (memoizado por request). */
export const getAuth = cache(async (): Promise<AuthContext | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const session = await db.session.findUnique({
    where: { tokenHash: sha256(token) },
    include: { user: true },
  });
  const now = Date.now();
  if (!session || session.expiresAt.getTime() < now || now - session.lastSeenAt.getTime() > IDLE_TIMEOUT_MS || !session.user.active) {
    if (session) await db.session.delete({ where: { id: session.id } }).catch(() => {});
    return null;
  }
  if (now - session.lastSeenAt.getTime() > 60_000) {
    await db.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
  }
  let member: Member | null = null;
  let org: { id: string; name: string; isDemo: boolean } | null = null;
  if (session.activeOrgId) {
    org = await db.organization.findFirst({ where: { id: session.activeOrgId, active: true }, select: { id: true, name: true, isDemo: true } });
    if (org) member = await db.member.findFirst({ where: { userId: session.userId, organizationId: org.id, active: true } });
    // Usuário comum precisa de vínculo ativo com a organização da sessão
    if (!member && !session.user.isSuperAdmin) org = null;
  }
  const u = session.user;
  const role = member?.role ?? null;
  return {
    user: { id: u.id, email: u.email, name: u.name, isSuperAdmin: u.isSuperAdmin, mustChangePassword: u.mustChangePassword, privacyAcceptedAt: u.privacyAcceptedAt },
    sessionId: session.id,
    orgId: org?.id ?? null,
    orgName: org?.name ?? null,
    orgIsDemo: org?.isDemo ?? false,
    member,
    role,
    can: (p) => can(role, u.isSuperAdmin, p),
  };
});

export async function requireAuth(): Promise<AuthContext> {
  const ctx = await getAuth();
  if (!ctx) redirect("/login");
  return ctx;
}

export type OrgContext = AuthContext & { orgId: string; orgName: string };

/** Exige sessão + organização ativa (+ permissão opcional). */
export async function requireOrg(perm?: Permission): Promise<OrgContext> {
  const ctx = await requireAuth();
  if (!ctx.orgId) redirect(ctx.user.isSuperAdmin ? "/app/admin/organizacoes" : "/login?error=sem-vinculo");
  if (perm && !ctx.can(perm)) redirect("/app?error=acesso-negado");
  return ctx as OrgContext;
}

/** Igual a requireOrg, mas para Route Handlers (retorna null em vez de redirecionar). */
export async function orgOrNull(perm?: Permission): Promise<OrgContext | null> {
  const ctx = await getAuth();
  if (!ctx?.orgId) return null;
  if (perm && !ctx.can(perm)) return null;
  return ctx as OrgContext;
}
