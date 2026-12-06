import { db } from "@/lib/db";
import { orgOrNull } from "@/lib/auth";
import { storage } from "@/lib/storage";

/**
 * Entrega privada de vídeos/PDFs com suporte a Range (streaming).
 * Acesso: quem gerencia/visualiza cursos da organização OU colaborador matriculado
 * em uma versão de curso que contenha a aula com este arquivo.
 */
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await orgOrNull();
  if (!ctx) return new Response("Não autenticado", { status: 401 });
  const asset = await db.asset.findFirst({ where: { id, organizationId: ctx.orgId } });
  if (!asset) return new Response("Não encontrado", { status: 404 });

  const manager = ctx.can("courses.manage") || ctx.can("courses.view_all");
  if (!manager) {
    const enrolled = ctx.member
      ? await db.enrollment.findFirst({
          where: {
            memberId: ctx.member.id,
            status: { not: "CANCELLED" },
            version: { modules: { some: { lessons: { some: { OR: [{ assetId: id }, { captionsAssetId: id }] } } } } },
          },
          select: { id: true },
        })
      : null;
    if (!enrolled) return new Response("Acesso negado", { status: 403 });
  }

  // Storage em nuvem: após autorizar, redireciona para URL assinada de curta duração
  const driver = storage();
  if (driver.signedReadUrl) {
    const url = await driver.signedReadUrl(asset.storageKey, 3 * 3600);
    return new Response(null, { status: 302, headers: { Location: url, "Cache-Control": "private, no-store" } });
  }
  const size = await storage().size(asset.storageKey);
  const headers: Record<string, string> = {
    "Content-Type": asset.mimeType,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, no-store",
    "Content-Disposition": `inline; filename="${encodeURIComponent(asset.originalName)}"`,
    "X-Content-Type-Options": "nosniff",
  };
  const range = req.headers.get("range");
  const m = range?.match(/^bytes=(\d*)-(\d*)$/);
  if (m && (m[1] || m[2])) {
    let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    let end = m[1] && m[2] ? Number(m[2]) : size - 1;
    end = Math.min(end, size - 1, start + 8 * 1024 * 1024 - 1); // fatias de até 8 MB
    if (start > end || start >= size) return new Response(null, { status: 416, headers: { "Content-Range": `bytes */${size}` } });
    start = Math.max(0, start);
    const body = await storage().get(asset.storageKey, { start, end });
    return new Response(body, { status: 206, headers: { ...headers, "Content-Range": `bytes ${start}-${end}/${size}`, "Content-Length": String(end - start + 1) } });
  }
  return new Response(await storage().get(asset.storageKey), { headers: { ...headers, "Content-Length": String(size) } });
}
