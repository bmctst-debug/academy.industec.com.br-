"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { requireOrg } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { issueCertificate } from "@/lib/services/learning";

const back = (q: string) => redirect(`/app/certificados?${q}`);

export async function cancelCertificateAction(formData: FormData) {
  const ctx = await requireOrg("certificates.manage");
  const { id, reason } = z.object({ id: z.string(), reason: z.string().trim().min(5, "Informe o motivo (mín. 5 caracteres).") }).parse({ id: formData.get("id"), reason: formData.get("reason") });
  const cert = await db.certificate.findFirst({ where: { id, organizationId: ctx.orgId, status: "VALID" } });
  if (!cert) back(`error=${encodeURIComponent("Certificado não encontrado ou já cancelado.")}`);
  await db.$transaction(async (tx) => {
    await tx.certificate.update({ where: { id }, data: { status: "CANCELLED", statusReason: reason } });
    await tx.certificateEvent.create({ data: { certificateId: id, type: "CANCELLED", actorUserId: ctx.user.id, reason } });
    await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "certificate.cancelled", entity: "Certificate", entityId: id, data: { reason } }, tx);
  });
  back(`ok=${encodeURIComponent(`Certificado ${cert!.code} cancelado.`)}`);
}

/** Substituição (correção de dados): o original é marcado como SUBSTITUÍDO e um novo é emitido. */
export async function reissueCertificateAction(formData: FormData) {
  const ctx = await requireOrg("certificates.manage");
  const parsed = z.object({ id: z.string(), reason: z.string().trim().min(5), holderName: z.string().trim().min(3).max(200) }).safeParse({ id: formData.get("id"), reason: formData.get("reason"), holderName: formData.get("holderName") });
  if (!parsed.success) back(`error=${encodeURIComponent("Informe o motivo e o nome correto.")}`);
  const { id, reason, holderName } = parsed.data!;
  const cert = await db.certificate.findFirst({ where: { id, organizationId: ctx.orgId, status: "VALID" } });
  if (!cert) back(`error=${encodeURIComponent("Certificado não encontrado ou não está válido.")}`);
  const novo = await issueCertificate(cert!.enrollmentId, ctx.user.id, { replacesId: cert!.id, holderNameOverride: holderName });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "certificate.replaced", entity: "Certificate", entityId: cert!.id, data: { reason, newCode: novo.code } });
  back(`ok=${encodeURIComponent(`Novo certificado ${novo.code} emitido em substituição a ${cert!.code}.`)}`);
}
