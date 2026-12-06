import { db } from "@/lib/db";
import { orgOrNull } from "@/lib/auth";
import { storage } from "@/lib/storage";
import { memberScope } from "@/lib/scope";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const ctx = await orgOrNull();
  if (!ctx) return new Response("Não autenticado", { status: 401 });
  const own = { enrollment: { memberId: ctx.member?.id ?? "__none__" } };
  const where = ctx.can("certificates.view_all") ? { OR: [own, { enrollment: { member: memberScope(ctx) } }] } : own;
  const cert = await db.certificate.findFirst({ where: { id, organizationId: ctx.orgId, ...where } });
  if (!cert) return new Response("Não encontrado", { status: 404 });
  const buf = await storage().getBuffer(cert.pdfStorageKey);
  await db.certificateEvent.create({ data: { certificateId: cert.id, type: "DOWNLOADED", actorUserId: ctx.user.id } });
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="certificado-${cert.code}.pdf"`,
      "Cache-Control": "private, no-store",
      "X-Certificate-SHA256": cert.pdfSha256,
    },
  });
}
