import { orgOrNull } from "@/lib/auth";
import { audit } from "@/lib/audit";
import { memberScope } from "@/lib/scope";
import { buildReport, REPORT_TYPES, reportToPdf, reportToXlsx, type ReportType } from "@/lib/services/reports";

export async function GET(req: Request, { params }: { params: Promise<{ type: string }> }) {
  const { type } = await params;
  if (!(type in REPORT_TYPES)) return new Response("Relatório inexistente", { status: 404 });
  const ctx = await orgOrNull();
  if (!ctx) return new Response("Não autenticado", { status: 401 });
  const url = new URL(req.url);
  const q = (k: string) => url.searchParams.get(k) || undefined;
  // Colaborador pode exportar apenas o próprio histórico; demais relatórios exigem permissão
  const selfHistory = type === "historico" && !ctx.can("reports.export");
  if (!selfHistory && !ctx.can("reports.export")) return new Response("Acesso negado", { status: 403 });
  if (type === "auditoria" && !ctx.can("audit.view")) return new Response("Acesso negado", { status: 403 });
  if (type === "historico" && !selfHistory && !q("membro")) return new Response("Informe o colaborador (membro)", { status: 400 });

  const report = await buildReport(type as ReportType, {
    orgId: ctx.orgId,
    orgName: ctx.orgName,
    scope: memberScope(ctx),
    contractId: q("contrato"),
    jobFunctionId: q("funcao"),
    departmentId: q("area"),
    unitId: q("unidade"),
    projectId: q("projeto"),
    memberId: selfHistory ? ctx.member?.id : q("membro"),
    from: q("de") ? new Date(`${q("de")}T00:00:00`) : undefined,
    to: q("ate") ? new Date(`${q("ate")}T23:59:59`) : undefined,
  });
  const format = q("formato") === "pdf" ? "pdf" : "xlsx";
  const buf = format === "pdf" ? await reportToPdf(report, ctx.orgName) : await reportToXlsx(report, ctx.orgName);
  await audit({ organizationId: ctx.orgId, actorUserId: ctx.user.id, action: "report.exported", entity: "Report", entityId: type, data: { format, rows: report.rows.length } });
  const stamp = new Date().toISOString().slice(0, 10);
  return new Response(new Uint8Array(buf), {
    headers: {
      "Content-Type": format === "pdf" ? "application/pdf" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${type}-${stamp}.${format}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
