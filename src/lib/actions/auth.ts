"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { audit } from "@/lib/audit";
import { clientInfo, createSession, destroySession, hashPassword, LOCK_MINUTES, MAX_FAILED_LOGINS, passwordPolicyError, requireAuth, verifyPassword } from "@/lib/auth";
import { randomToken, sha256 } from "@/lib/crypto";
import { rateLimit } from "@/lib/rate-limit";
import { sendMail } from "@/lib/email";
import { env } from "@/lib/env";

const GENERIC = "E-mail ou senha inválidos.";

export async function loginAction(formData: FormData) {
  const parsed = z.object({ email: z.string().email(), password: z.string().min(1) }).safeParse({
    email: String(formData.get("email") ?? "").trim().toLowerCase(),
    password: formData.get("password"),
  });
  if (!parsed.success) redirect(`/login?error=${encodeURIComponent(GENERIC)}`);
  const { email, password } = parsed.data;
  const { ip } = await clientInfo();
  if (!rateLimit(`login:${ip}`, 20, 15 * 60_000)) redirect(`/login?error=${encodeURIComponent("Muitas tentativas. Aguarde alguns minutos.")}`);

  const user = await db.user.findUnique({ where: { email }, include: { memberships: { where: { active: true, organization: { active: true } }, orderBy: { createdAt: "asc" } } } });
  if (!user || !user.active) {
    await verifyPassword(password, "$2a$12$invalidinvalidinvalidinvalidinvalidinvalidinvalidinva"); // tempo constante
    redirect(`/login?error=${encodeURIComponent(GENERIC)}`);
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    redirect(`/login?error=${encodeURIComponent(`Conta temporariamente bloqueada por excesso de tentativas. Tente novamente em até ${LOCK_MINUTES} minutos.`)}`);
  }
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    const failed = user.failedLogins + 1;
    await db.user.update({
      where: { id: user.id },
      data: { failedLogins: failed >= MAX_FAILED_LOGINS ? 0 : failed, lockedUntil: failed >= MAX_FAILED_LOGINS ? new Date(Date.now() + LOCK_MINUTES * 60_000) : null },
    });
    await audit({ actorUserId: user.id, action: failed >= MAX_FAILED_LOGINS ? "auth.locked" : "auth.login_failed", entity: "User", entityId: user.id, ip });
    redirect(`/login?error=${encodeURIComponent(GENERIC)}`);
  }
  if (!user.isSuperAdmin && user.memberships.length === 0) redirect(`/login?error=${encodeURIComponent("Seu usuário não possui vínculo ativo com nenhuma empresa.")}`);

  await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null, lastLoginAt: new Date() } });
  await createSession(user.id, user.memberships[0]?.organizationId ?? null);
  await audit({ organizationId: user.memberships[0]?.organizationId, actorUserId: user.id, action: "auth.login", entity: "User", entityId: user.id, ip });
  redirect(user.mustChangePassword ? "/app/conta?force=1" : "/app");
}

export async function logoutAction() {
  await destroySession();
  redirect("/login?ok=Sessão encerrada.");
}

export async function requestResetAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const { ip } = await clientInfo();
  const done = `/recuperar-senha?ok=${encodeURIComponent("Se o e-mail estiver cadastrado, você receberá um link para redefinir a senha.")}`;
  if (!rateLimit(`reset:${ip}`, 5, 15 * 60_000)) redirect(done);
  const user = await db.user.findUnique({ where: { email } });
  if (user?.active) {
    const token = randomToken(32);
    await db.passwordResetToken.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 60 * 60_000) } });
    await sendMail({
      to: user.email,
      subject: "Redefinição de senha — Industec + Segura Academy",
      text: `Olá, ${user.name}.\n\nPara redefinir sua senha, acesse (válido por 1 hora):\n${env.appUrl}/redefinir-senha/${token}\n\nSe você não solicitou, ignore este e-mail.`,
    });
    await audit({ actorUserId: user.id, action: "auth.reset_requested", entity: "User", entityId: user.id, ip });
  }
  redirect(done);
}

export async function resetPasswordAction(formData: FormData) {
  const token = String(formData.get("token") ?? "");
  const password = String(formData.get("password") ?? "");
  const confirm = String(formData.get("confirm") ?? "");
  const back = (msg: string) => redirect(`/redefinir-senha/${encodeURIComponent(token)}?error=${encodeURIComponent(msg)}`);
  if (password !== confirm) back("As senhas não conferem.");
  const policy = passwordPolicyError(password);
  if (policy) back(policy);
  const rec = await db.passwordResetToken.findUnique({ where: { tokenHash: sha256(token) } });
  if (!rec || rec.usedAt || rec.expiresAt < new Date()) back("Link inválido ou expirado. Solicite novamente.");
  await db.$transaction([
    db.user.update({ where: { id: rec!.userId }, data: { passwordHash: await hashPassword(password), failedLogins: 0, lockedUntil: null, mustChangePassword: false } }),
    db.passwordResetToken.update({ where: { id: rec!.id }, data: { usedAt: new Date() } }),
    db.session.deleteMany({ where: { userId: rec!.userId } }), // encerra sessões existentes
  ]);
  await audit({ actorUserId: rec!.userId, action: "auth.password_reset", entity: "User", entityId: rec!.userId });
  redirect(`/login?ok=${encodeURIComponent("Senha redefinida. Faça login.")}`);
}

export async function changePasswordAction(formData: FormData) {
  const ctx = await requireAuth();
  const current = String(formData.get("current") ?? "");
  const password = String(formData.get("password") ?? "");
  const back = (q: string) => redirect(`/app/conta?${q}`);
  if (password !== String(formData.get("confirm") ?? "")) back(`error=${encodeURIComponent("As senhas não conferem.")}`);
  const policy = passwordPolicyError(password);
  if (policy) back(`error=${encodeURIComponent(policy)}`);
  const user = await db.user.findUniqueOrThrow({ where: { id: ctx.user.id } });
  if (!(await verifyPassword(current, user.passwordHash))) back(`error=${encodeURIComponent("Senha atual incorreta.")}`);
  await db.user.update({ where: { id: user.id }, data: { passwordHash: await hashPassword(password), mustChangePassword: false } });
  await db.session.deleteMany({ where: { userId: user.id, id: { not: ctx.sessionId } } });
  await audit({ organizationId: ctx.orgId, actorUserId: user.id, action: "auth.password_changed", entity: "User", entityId: user.id });
  back(`ok=${encodeURIComponent("Senha alterada com sucesso. Outras sessões foram encerradas.")}`);
}

export async function acceptPrivacyAction() {
  const ctx = await requireAuth();
  await db.user.update({ where: { id: ctx.user.id }, data: { privacyAcceptedAt: new Date() } });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "lgpd.privacy_accepted", entity: "User", entityId: ctx.user.id });
  redirect("/app");
}

export async function switchOrgAction(formData: FormData) {
  const ctx = await requireAuth();
  const orgId = String(formData.get("orgId") ?? "");
  const allowed = ctx.user.isSuperAdmin
    ? await db.organization.findFirst({ where: { id: orgId, active: true } })
    : await db.member.findFirst({ where: { userId: ctx.user.id, organizationId: orgId, active: true } });
  if (!allowed) redirect("/app?error=acesso-negado");
  await db.session.update({ where: { id: ctx.sessionId }, data: { activeOrgId: orgId } });
  await audit({ organizationId: orgId, actorUserId: ctx.user.id, action: "auth.switch_org", entity: "Organization", entityId: orgId });
  redirect("/app");
}
