import { z } from "zod";
import { db } from "@/lib/db";
import { orgOrNull } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { json, sameOrigin } from "@/lib/http";
import { ALLOWED_UPLOADS, storage, storageKeyFor } from "@/lib/storage";

/**
 * Upload direto ao storage em nuvem (necessário na Vercel, que limita o corpo das requisições).
 *  1) { step: "sign", name, mime, size } → { key, uploadUrl }  — o navegador faz PUT do arquivo em uploadUrl
 *  2) { step: "confirm", key, name, mime } → { id }           — o servidor confere o objeto e registra o Asset
 */
const Body = z.discriminatedUnion("step", [
  z.object({ step: z.literal("sign"), name: z.string().min(1).max(200), mime: z.string(), size: z.number().int().positive() }),
  z.object({ step: z.literal("confirm"), key: z.string().min(5).max(400), name: z.string().min(1).max(200), mime: z.string() }),
]);

export async function POST(req: Request) {
  if (!sameOrigin(req)) return json({ error: "origem inválida" }, 403);
  const ctx = await orgOrNull("courses.manage");
  if (!ctx) return json({ error: "acesso negado" }, 403);
  const driver = storage();
  if (!driver.signedUploadUrl || !driver.stat) return json({ error: "Upload direto indisponível neste armazenamento." }, 400);
  const parsed = Body.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return json({ error: "dados inválidos" }, 400);
  const b = parsed.data;
  const rule = ALLOWED_UPLOADS[b.mime];
  if (!rule) return json({ error: `Tipo de arquivo não permitido (${b.mime || "desconhecido"}). Use MP4, WebM, PDF, VTT, PNG ou JPG.` }, 415);

  if (b.step === "sign") {
    if (b.size > rule.maxMb * 1024 * 1024) return json({ error: `Arquivo excede ${rule.maxMb} MB.` }, 413);
    const key = storageKeyFor(ctx.orgId, b.name);
    return json({ key, uploadUrl: await driver.signedUploadUrl(key) });
  }

  // confirm: a chave precisa pertencer à empresa ativa e o objeto precisa existir
  if (!b.key.startsWith(`${ctx.orgId}/`) || b.key.includes("..")) return json({ error: "chave inválida" }, 400);
  const info = await driver.stat(b.key);
  if (!info || info.size === 0) return json({ error: "Arquivo não encontrado no armazenamento." }, 404);
  if (info.size > rule.maxMb * 1024 * 1024) {
    await driver.remove(b.key);
    return json({ error: `Arquivo excede ${rule.maxMb} MB.` }, 413);
  }
  const existing = await db.asset.findUnique({ where: { storageKey: b.key } });
  if (existing) return json({ id: existing.id, name: existing.originalName, size: existing.sizeBytes, kind: rule.kind });
  const asset = await db.asset.create({
    data: { organizationId: ctx.orgId, storageKey: b.key, mimeType: b.mime, sizeBytes: info.size, originalName: b.name, sha256: `etag:${(info.etag ?? "").replace(/"/g, "")}`, uploadedById: ctx.user.id },
  });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "asset.uploaded", entity: "Asset", entityId: asset.id, data: { name: b.name, size: info.size, direct: true } });
  return json({ id: asset.id, name: b.name, size: info.size, kind: rule.kind });
}
