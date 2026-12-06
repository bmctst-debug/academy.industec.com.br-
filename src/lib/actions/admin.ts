"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import type { Role } from "@prisma/client";
import { db } from "@/lib/db";
import { hashPassword, requireAuth, requireOrg } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { encrypt, randomToken, sha256 } from "@/lib/crypto";
import { isValidCpf, onlyDigits, slugify } from "@/lib/domain/format";
import { sendMail } from "@/lib/email";
import { env } from "@/lib/env";
import { setSecretFlash } from "@/lib/flash";

const enc = encodeURIComponent;
const s = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() ? v.trim() : null;
};
const ROLES = ["SSMA_ADMIN", "MANAGER", "INSTRUCTOR", "EMPLOYEE", "AUDITOR"] as const;

async function validRefs(orgId: string, fd: FormData) {
  const ids = { jobFunctionId: s(fd, "jobFunctionId"), contractId: s(fd, "contractId"), projectId: s(fd, "projectId"), departmentId: s(fd, "departmentId"), unitId: s(fd, "unitId") };
  const checks = await Promise.all([
    ids.jobFunctionId ? db.jobFunction.count({ where: { id: ids.jobFunctionId, organizationId: orgId } }) : 1,
    ids.contractId ? db.contract.count({ where: { id: ids.contractId, organizationId: orgId } }) : 1,
    ids.projectId ? db.project.count({ where: { id: ids.projectId, contract: { organizationId: orgId }, ...(ids.contractId && { contractId: ids.contractId }) } }) : 1,
    ids.departmentId ? db.department.count({ where: { id: ids.departmentId, organizationId: orgId } }) : 1,
    ids.unitId ? db.unit.count({ where: { id: ids.unitId, organizationId: orgId } }) : 1,
  ]);
  return checks.every((c) => c > 0) ? ids : null;
}

export async function createUserAction(fd: FormData) {
  const ctx = await requireOrg("users.manage");
  const back = (q: string) => redirect(`/app/admin/usuarios?${q}`);
  const p = z.object({ name: z.string().trim().min(3).max(150), email: z.string().trim().toLowerCase().email(), role: z.enum(ROLES) }).safeParse({ name: fd.get("name"), email: fd.get("email"), role: fd.get("role") });
  if (!p.success) back(`error=${enc("Informe nome, e-mail válido e perfil.")}`);
  const { name, email, role } = p.data!;
  if (role === "SSMA_ADMIN" && !ctx.can("users.manage")) back(`error=${enc("Sem permissão.")}`);
  const cpfRaw = s(fd, "cpf");
  if (cpfRaw && !isValidCpf(cpfRaw)) back(`error=${enc("CPF inválido.")}`);
  const refs = await validRefs(ctx.orgId, fd);
  if (!refs) back(`error=${enc("Estrutura organizacional inválida.")}`);

  let user = await db.user.findUnique({ where: { email } });
  let tempPassword: string | null = null;
  if (user) {
    if (await db.member.findFirst({ where: { userId: user.id, organizationId: ctx.orgId } })) back(`error=${enc("Este e-mail já está vinculado à empresa.")}`);
  } else {
    tempPassword = `Isa-${randomToken(9)}9`;
    user = await db.user.create({ data: { name, email, passwordHash: await hashPassword(tempPassword), mustChangePassword: true } });
  }
  const cpf = cpfRaw ? onlyDigits(cpfRaw) : null;
  const member = await db.member.create({
    data: { userId: user.id, organizationId: ctx.orgId, role, registration: s(fd, "registration"), cpfEncrypted: cpf ? encrypt(cpf) : null, cpfLast4: cpf ? cpf.slice(-4) : null, ...refs! },
  });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "member.created", entity: "Member", entityId: member.id, data: { email, role, existingUser: !tempPassword } });

  if (tempPassword) {
    const token = randomToken(32);
    await db.passwordResetToken.create({ data: { userId: user.id, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 72 * 3600_000) } });
    await sendMail({ to: email, subject: "Seu acesso à Industec + Segura Academy", text: `Olá, ${name}.\n\nVocê foi cadastrado(a) na plataforma de treinamentos ${ctx.orgName}.\nDefina sua senha (link válido por 72 horas):\n${env.appUrl}/redefinir-senha/${token}\n` });
    await setSecretFlash(`${email}|${tempPassword}`);
  }
  back(`ok=${enc(tempPassword ? "Usuário criado. Um convite para definir a senha foi enviado por e-mail." : "Usuário existente vinculado à empresa.")}`);
}

export async function updateMemberAction(fd: FormData) {
  const ctx = await requireOrg("users.manage");
  const id = String(fd.get("memberId"));
  const back = (q: string) => redirect(`/app/admin/usuarios/${id}?${q}`);
  const member = await db.member.findFirst({ where: { id, organizationId: ctx.orgId }, include: { user: true } });
  if (!member) redirect("/app/admin/usuarios");
  const role = String(fd.get("role")) as Role;
  if (!ROLES.includes(role as (typeof ROLES)[number])) back(`error=${enc("Perfil inválido.")}`);
  if (member!.userId === ctx.user.id && role !== member!.role) back(`error=${enc("Você não pode alterar o próprio perfil.")}`);
  const refs = await validRefs(ctx.orgId, fd);
  if (!refs) back(`error=${enc("Estrutura organizacional inválida.")}`);
  const cpfRaw = s(fd, "cpf");
  if (cpfRaw && !isValidCpf(cpfRaw)) back(`error=${enc("CPF inválido.")}`);
  const cpf = cpfRaw ? onlyDigits(cpfRaw) : null;
  const name = s(fd, "name");
  const active = fd.get("active") === "on";
  if (member!.userId === ctx.user.id && !active) back(`error=${enc("Você não pode desativar a si mesmo.")}`);
  await db.$transaction(async (tx) => {
    await tx.member.update({ where: { id }, data: { role, registration: s(fd, "registration"), active, ...refs!, ...(cpf && { cpfEncrypted: encrypt(cpf), cpfLast4: cpf.slice(-4) }) } });
    if (name && name !== member!.user.name) await tx.user.update({ where: { id: member!.userId }, data: { name } });
    if (!active) await tx.session.deleteMany({ where: { userId: member!.userId, activeOrgId: ctx.orgId } });
    await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "member.updated", entity: "Member", entityId: id, data: { role, active, cpfChanged: !!cpf } }, tx);
  });
  back(`ok=${enc("Dados salvos.")}`);
}

/** LGPD: anonimiza o titular. Certificados mantêm o snapshot do nome por obrigação de guarda (documentado). */
export async function anonymizeUserAction(fd: FormData) {
  const ctx = await requireOrg("users.manage");
  const id = String(fd.get("memberId"));
  const member = await db.member.findFirst({ where: { id, organizationId: ctx.orgId }, include: { user: { include: { memberships: true } } } });
  if (!member || member.userId === ctx.user.id) redirect(`/app/admin/usuarios?error=${enc("Operação não permitida.")}`);
  if (member!.user.memberships.length > 1 && !ctx.user.isSuperAdmin) redirect(`/app/admin/usuarios/${id}?error=${enc("Titular vinculado a outras empresas: solicite ao superadministrador.")}`);
  const anonEmail = `anonimizado+${member!.userId}@invalid.local`;
  await db.$transaction(async (tx) => {
    await tx.user.update({ where: { id: member!.userId }, data: { name: `Titular anonimizado ${member!.userId.slice(-6)}`, email: anonEmail, active: false, passwordHash: await hashPassword(randomToken(24)), anonymizedAt: new Date() } });
    await tx.member.updateMany({ where: { userId: member!.userId }, data: { cpfEncrypted: null, cpfLast4: null, registration: null, active: false } });
    await tx.session.deleteMany({ where: { userId: member!.userId } });
    await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "lgpd.user_anonymized", entity: "User", entityId: member!.userId }, tx);
  });
  redirect(`/app/admin/usuarios?ok=${enc("Titular anonimizado. Certificados emitidos foram preservados por obrigação de guarda.")}`);
}

export async function sendResetLinkAction(fd: FormData) {
  const ctx = await requireOrg("users.manage");
  const id = String(fd.get("memberId"));
  const member = await db.member.findFirst({ where: { id, organizationId: ctx.orgId }, include: { user: true } });
  if (!member) redirect("/app/admin/usuarios");
  const token = randomToken(32);
  await db.passwordResetToken.create({ data: { userId: member!.userId, tokenHash: sha256(token), expiresAt: new Date(Date.now() + 24 * 3600_000) } });
  await sendMail({ to: member!.user.email, subject: "Redefinição de senha — Industec + Segura Academy", text: `Olá, ${member!.user.name}.\n\nDefina uma nova senha (válido por 24 horas):\n${env.appUrl}/redefinir-senha/${token}\n` });
  await db.user.update({ where: { id: member!.userId }, data: { failedLogins: 0, lockedUntil: null } });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "member.reset_link_sent", entity: "Member", entityId: id });
  redirect(`/app/admin/usuarios/${id}?ok=${enc("Link de redefinição enviado e bloqueio removido.")}`);
}

// ───────── Estrutura organizacional ─────────

export async function saveStructureAction(fd: FormData) {
  const ctx = await requireOrg("structure.manage");
  const kind = String(fd.get("kind"));
  const back = (q: string) => redirect(`/app/admin/estrutura?${q}`);
  const name = s(fd, "name");
  if (!name) back(`error=${enc("Informe o nome.")}`);
  try {
    if (kind === "unit") await db.unit.create({ data: { organizationId: ctx.orgId, name: name!, city: s(fd, "city") } });
    else if (kind === "department") await db.department.create({ data: { organizationId: ctx.orgId, name: name! } });
    else if (kind === "jobFunction") await db.jobFunction.create({ data: { organizationId: ctx.orgId, name: name!, cbo: s(fd, "cbo"), ghe: s(fd, "ghe"), risks: s(fd, "risks"), activities: s(fd, "activities") } });
    else if (kind === "contract") {
      const code = s(fd, "code");
      if (!code) back(`error=${enc("Informe o código do contrato.")}`);
      await db.contract.create({ data: { organizationId: ctx.orgId, code: code!.toUpperCase(), name: name!, client: s(fd, "client"), startsAt: s(fd, "startsAt") ? new Date(s(fd, "startsAt")!) : null, endsAt: s(fd, "endsAt") ? new Date(s(fd, "endsAt")!) : null } });
    } else if (kind === "project") {
      const contractId = s(fd, "contractId");
      if (!contractId || !(await db.contract.count({ where: { id: contractId, organizationId: ctx.orgId } }))) back(`error=${enc("Contrato inválido.")}`);
      await db.project.create({ data: { contractId: contractId!, name: name! } });
    } else back(`error=${enc("Tipo inválido.")}`);
  } catch (e) {
    if ((e as { code?: string }).code === "P2002") back(`error=${enc("Já existe um registro com esse nome/código.")}`);
    throw e;
  }
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: `structure.${kind}_created`, entity: kind, data: { name } });
  back(`ok=${enc("Registro criado.")}`);
}

export async function deleteStructureAction(fd: FormData) {
  const ctx = await requireOrg("structure.manage");
  const kind = String(fd.get("kind"));
  const id = String(fd.get("id"));
  const where = { id, organizationId: ctx.orgId };
  if (kind === "unit") await db.unit.deleteMany({ where });
  else if (kind === "department") await db.department.deleteMany({ where });
  else if (kind === "jobFunction") await db.jobFunction.deleteMany({ where });
  else if (kind === "contract") await db.contract.deleteMany({ where });
  else if (kind === "project") await db.project.deleteMany({ where: { id, contract: { organizationId: ctx.orgId } } });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: `structure.${kind}_deleted`, entity: kind, entityId: id });
  redirect(`/app/admin/estrutura?ok=${enc("Registro removido.")}`);
}

// ───────── Matriz ─────────

export async function saveRequirementAction(fd: FormData) {
  const ctx = await requireOrg("matrix.manage");
  const back = (q: string) => redirect(`/app/matriz?aba=requisitos&${q}`);
  const jobFunctionId = s(fd, "jobFunctionId");
  const courseId = s(fd, "courseId");
  const contractId = s(fd, "contractId");
  const periodicity = s(fd, "periodicityMonths");
  if (!jobFunctionId || !courseId) back(`error=${enc("Selecione função e curso.")}`);
  const [f, c, k] = await Promise.all([
    db.jobFunction.count({ where: { id: jobFunctionId!, organizationId: ctx.orgId } }),
    db.course.count({ where: { id: courseId!, organizationId: ctx.orgId } }),
    contractId ? db.contract.count({ where: { id: contractId, organizationId: ctx.orgId } }) : 1,
  ]);
  if (!f || !c || !k) back(`error=${enc("Referência inválida.")}`);
  const dup = await db.trainingRequirement.findFirst({ where: { jobFunctionId: jobFunctionId!, courseId: courseId!, contractId } });
  if (dup) back(`error=${enc("Requisito já cadastrado para esta função/curso/contrato.")}`);
  const r = await db.trainingRequirement.create({
    data: {
      organizationId: ctx.orgId, jobFunctionId: jobFunctionId!, courseId: courseId!, contractId,
      mandatory: fd.get("mandatory") === "on", periodicityMonths: periodicity ? Number.parseInt(periodicity, 10) : null,
      basis: s(fd, "basis"), validatedBy: s(fd, "validatedBy"),
    },
  });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "matrix.requirement_created", entity: "TrainingRequirement", entityId: r.id });
  back(`ok=${enc("Requisito adicionado à matriz.")}`);
}

export async function deleteRequirementAction(fd: FormData) {
  const ctx = await requireOrg("matrix.manage");
  const id = String(fd.get("id"));
  await db.trainingRequirement.deleteMany({ where: { id, organizationId: ctx.orgId } });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "matrix.requirement_deleted", entity: "TrainingRequirement", entityId: id });
  redirect(`/app/matriz?aba=requisitos&ok=${enc("Requisito removido.")}`);
}

// ───────── Superadmin: empresas ─────────

export async function createOrganizationAction(fd: FormData) {
  const ctx = await requireAuth();
  if (!ctx.user.isSuperAdmin) redirect("/app?error=acesso-negado");
  const name = s(fd, "name");
  const cnpj = s(fd, "cnpj") ? onlyDigits(s(fd, "cnpj")!) : null;
  if (!name) redirect(`/app/admin/organizacoes?error=${enc("Informe o nome.")}`);
  if (cnpj && cnpj.length !== 14) redirect(`/app/admin/organizacoes?error=${enc("CNPJ deve ter 14 dígitos.")}`);
  let slug = slugify(name!);
  for (let i = 2; await db.organization.findUnique({ where: { slug } }); i++) slug = `${slugify(name!)}-${i}`;
  const org = await db.organization.create({ data: { name: name!, cnpj, slug } });
  await audit({ organizationId: org.id, actorUserId: ctx.user.id, action: "organization.created", entity: "Organization", entityId: org.id });
  redirect(`/app/admin/organizacoes?ok=${enc(`Empresa ${name} criada. Selecione-a no menu e cadastre um Administrador de SSMA.`)}`);
}

export async function toggleOrganizationAction(fd: FormData) {
  const ctx = await requireAuth();
  if (!ctx.user.isSuperAdmin) redirect("/app?error=acesso-negado");
  const org = await db.organization.findUniqueOrThrow({ where: { id: String(fd.get("id")) } });
  await db.organization.update({ where: { id: org.id }, data: { active: !org.active } });
  await audit({ organizationId: org.id, actorUserId: ctx.user.id, action: org.active ? "organization.deactivated" : "organization.activated", entity: "Organization", entityId: org.id });
  redirect("/app/admin/organizacoes");
}
