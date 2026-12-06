import { db } from "@/lib/db";
import { orgOrNull } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { json, sameOrigin } from "@/lib/http";
import { ALLOWED_UPLOADS, storage, storageKeyFor } from "@/lib/storage";

/**
 * Upload em streaming (corpo bruto), adequado para vídeos grandes.
 * Headers: Content-Type, X-File-Name (URI-encoded).
 */
export async function PUT(req: Request) {
  if (!sameOrigin(req)) return json({ error: "origem inválida" }, 403);
  const ctx = await orgOrNull("courses.manage");
  if (!ctx) return json({ error: "acesso negado" }, 403);
  const mime = (req.headers.get("content-type") ?? "").split(";")[0].trim();
  const rule = ALLOWED_UPLOADS[mime];
  if (!rule) return json({ error: `Tipo de arquivo não permitido (${mime || "desconhecido"}). Use MP4, WebM, PDF, VTT, PNG ou JPG.` }, 415);
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > rule.maxMb * 1024 * 1024) return json({ error: `Arquivo excede ${rule.maxMb} MB.` }, 413);
  const name = decodeURIComponent(req.headers.get("x-file-name") ?? "arquivo").slice(0, 200);
  if (!req.body) return json({ error: "arquivo vazio" }, 400);

  const key = storageKeyFor(ctx.orgId, name);
  const { size, sha256 } = await storage().put(key, req.body, mime);
  if (size > rule.maxMb * 1024 * 1024 || size === 0) {
    await storage().remove(key);
    return json({ error: "Tamanho de arquivo inválido." }, 413);
  }
  const asset = await db.asset.create({ data: { organizationId: ctx.orgId, storageKey: key, mimeType: mime, sizeBytes: size, originalName: name, sha256, uploadedById: ctx.user.id } });
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "asset.uploaded", entity: "Asset", entityId: asset.id, data: { name, size, sha256 } });
  return json({ id: asset.id, name, size, kind: rule.kind });
}
