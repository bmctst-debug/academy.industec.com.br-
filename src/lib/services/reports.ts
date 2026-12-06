import "server-only";
import { INDUSTEC_LOGO_PNG } from "@/lib/brand-logo";
import type { Prisma } from "@prisma/client";
import ExcelJS from "exceljs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { db } from "@/lib/db";
import { computeMatrix } from "./matrix";
import { fmtDate, fmtDateTime } from "@/lib/domain/format";
import { MATRIX_LABEL } from "@/lib/domain/matrix";
import { CERT_STATUS, ENROLLMENT_STATUS, certDisplayStatus } from "@/lib/labels";

export type Column = { key: string; label: string; width?: number };
export type Report = { title: string; subtitle?: string; columns: Column[]; rows: Record<string, string | number | null>[] };

export const REPORT_TYPES = {
  certificados: "Certificados emitidos",
  vencimentos: "Vencidos e próximos do vencimento",
  matriz: "Matriz de capacitação",
  capacitacoes: "Capacitações por colaborador/contrato/função",
  historico: "Histórico individual",
  indicadores: "Indicadores mensais",
  auditoria: "Trilha de auditoria",
} as const;
export type ReportType = keyof typeof REPORT_TYPES;

export type ReportParams = { orgId: string; orgName: string; scope: Prisma.MemberWhereInput; contractId?: string; jobFunctionId?: string; departmentId?: string; unitId?: string; projectId?: string; memberId?: string; from?: Date; to?: Date };

function memberWhere(p: ReportParams): Prisma.MemberWhereInput {
  return {
    ...p.scope,
    organizationId: p.orgId,
    ...(p.contractId && { contractId: p.contractId }),
    ...(p.jobFunctionId && { jobFunctionId: p.jobFunctionId }),
    ...(p.departmentId && { departmentId: p.departmentId }),
    ...(p.unitId && { unitId: p.unitId }),
    ...(p.projectId && { projectId: p.projectId }),
    ...(p.memberId && { id: p.memberId }),
  };
}
const period = (p: ReportParams) => (p.from || p.to ? { gte: p.from, lte: p.to } : undefined);
const num = (d: unknown) => (d === null || d === undefined ? null : Number(String(d)));

export async function buildReport(type: ReportType, p: ReportParams): Promise<Report> {
  const mw = memberWhere(p);
  const now = new Date();
  switch (type) {
    case "certificados":
    case "vencimentos": {
      const where: Prisma.CertificateWhereInput =
        type === "vencimentos"
          ? { organizationId: p.orgId, status: "VALID", validUntil: { not: null, lte: new Date(now.getTime() + 60 * 86_400_000) }, enrollment: { member: mw } }
          : { organizationId: p.orgId, enrollment: { member: mw }, ...(period(p) && { issuedAt: period(p) }) };
      const certs = await db.certificate.findMany({ where, include: { enrollment: { include: { member: { include: { contract: true, jobFunction: true } } } } }, orderBy: type === "vencimentos" ? { validUntil: "asc" } : { issuedAt: "desc" } });
      return {
        title: REPORT_TYPES[type],
        columns: [
          { key: "codigo", label: "Código", width: 20 }, { key: "colaborador", label: "Colaborador", width: 28 }, { key: "matricula", label: "Matrícula", width: 12 },
          { key: "contrato", label: "Contrato", width: 12 }, { key: "funcao", label: "Função", width: 20 }, { key: "curso", label: "Curso", width: 34 },
          { key: "carga", label: "CH (h)", width: 8 }, { key: "conclusao", label: "Conclusão", width: 12 }, { key: "validade", label: "Validade", width: 12 }, { key: "status", label: "Status", width: 12 },
        ],
        rows: certs.map((c) => ({
          codigo: c.code, colaborador: c.holderName, matricula: c.enrollment.member.registration, contrato: c.enrollment.member.contract?.code ?? null,
          funcao: c.enrollment.member.jobFunction?.name ?? null, curso: `${c.courseCode} — ${c.courseTitle}`, carga: num(c.workloadHours),
          conclusao: fmtDate(c.completedAt), validade: c.validUntil ? fmtDate(c.validUntil) : "Sem validade", status: CERT_STATUS[certDisplayStatus(c, now)].label,
        })),
      };
    }
    case "matriz": {
      const m = await computeMatrix(p.orgId, mw, now);
      return {
        title: REPORT_TYPES.matriz,
        subtitle: `Conformidade dos requisitos obrigatórios: ${m.compliance === null ? "—" : `${m.compliance}%`}`,
        columns: [
          { key: "colaborador", label: "Colaborador", width: 28 }, { key: "matricula", label: "Matrícula", width: 12 }, { key: "funcao", label: "Função", width: 20 }, { key: "contrato", label: "Contrato", width: 12 },
          { key: "curso", label: "Treinamento", width: 34 }, { key: "tipo", label: "Requisito", width: 12 }, { key: "periodicidade", label: "Periodicidade", width: 12 },
          { key: "conclusao", label: "Conclusão", width: 12 }, { key: "vencimento", label: "Vencimento", width: 12 }, { key: "status", label: "Situação", width: 18 },
        ],
        rows: m.cells.map((c) => ({
          colaborador: c.memberName, matricula: c.registration, funcao: c.jobFunction, contrato: c.contract, curso: `${c.courseCode} — ${c.courseTitle}`,
          tipo: c.mandatory ? "Obrigatório" : "Recomendado", periodicidade: c.periodicityMonths ? `${c.periodicityMonths} meses` : "—",
          conclusao: fmtDate(c.completedAt), vencimento: fmtDate(c.expiresAt), status: MATRIX_LABEL[c.status],
        })),
      };
    }
    case "capacitacoes":
    case "historico": {
      const es = await db.enrollment.findMany({
        where: { member: mw, ...(period(p) && { createdAt: period(p) }) },
        include: { member: { include: { user: true, contract: true, jobFunction: true } }, version: { include: { course: true } }, attempts: { select: { scorePercent: true, passed: true } } },
        orderBy: [{ member: { user: { name: "asc" } } }, { createdAt: "desc" }],
      });
      const first = es[0]?.member;
      return {
        title: type === "historico" && first ? `Histórico individual — ${first.user.name}` : REPORT_TYPES[type],
        subtitle: type === "historico" && first ? `Matrícula ${first.registration ?? "—"} · ${first.jobFunction?.name ?? "sem função"} · ${first.contract?.code ?? "sem contrato"}` : undefined,
        columns: [
          ...(type === "capacitacoes" ? [{ key: "colaborador", label: "Colaborador", width: 28 }, { key: "contrato", label: "Contrato", width: 12 }, { key: "funcao", label: "Função", width: 20 }] : []),
          { key: "curso", label: "Curso", width: 34 }, { key: "versao", label: "Versão", width: 8 }, { key: "carga", label: "CH (h)", width: 8 }, { key: "status", label: "Situação", width: 16 },
          { key: "inicio", label: "Início", width: 12 }, { key: "conclusao", label: "Conclusão", width: 12 }, { key: "tentativas", label: "Tentativas", width: 10 }, { key: "nota", label: "Melhor nota (%)", width: 12 },
        ],
        rows: es.map((e) => ({
          colaborador: e.member.user.name, contrato: e.member.contract?.code ?? null, funcao: e.member.jobFunction?.name ?? null,
          curso: `${e.version.course.code} — ${e.version.course.title}`, versao: e.version.version, carga: num(e.version.workloadHours), status: ENROLLMENT_STATUS[e.status].label,
          inicio: fmtDate(e.startedAt), conclusao: fmtDate(e.completedAt), tentativas: e.attempts.length,
          nota: e.attempts.length ? Math.max(...e.attempts.map((a) => num(a.scorePercent) ?? 0)) : null,
        })),
      };
    }
    case "indicadores": {
      const since = new Date(now.getFullYear(), now.getMonth() - 11, 1);
      const [enrollments, certs, attempts] = await Promise.all([
        db.enrollment.findMany({ where: { member: mw, completedAt: { gte: since } }, select: { completedAt: true, version: { select: { workloadHours: true } } } }),
        db.certificate.findMany({ where: { organizationId: p.orgId, enrollment: { member: mw }, issuedAt: { gte: since } }, select: { issuedAt: true } }),
        db.assessmentAttempt.findMany({ where: { enrollment: { member: mw }, submittedAt: { gte: since } }, select: { submittedAt: true, passed: true, scorePercent: true } }),
      ]);
      const rows = [];
      for (let i = 0; i < 12; i++) {
        const d = new Date(since.getFullYear(), since.getMonth() + i, 1);
        const same = (x: Date | null) => !!x && x.getFullYear() === d.getFullYear() && x.getMonth() === d.getMonth();
        const ee = enrollments.filter((e) => same(e.completedAt));
        const aa = attempts.filter((a) => same(a.submittedAt));
        rows.push({
          mes: d.toLocaleDateString("pt-BR", { month: "long", year: "numeric" }),
          concluidos: ee.length,
          horas: Math.round(ee.reduce((s, e) => s + (num(e.version.workloadHours) ?? 0), 0) * 10) / 10,
          certificados: certs.filter((c) => same(c.issuedAt)).length,
          avaliacoes: aa.length,
          aprovacao: aa.length ? Math.round((aa.filter((a) => a.passed).length / aa.length) * 1000) / 10 : null,
          media: aa.length ? Math.round((aa.reduce((s, a) => s + (num(a.scorePercent) ?? 0), 0) / aa.length) * 10) / 10 : null,
        });
      }
      return {
        title: REPORT_TYPES.indicadores,
        subtitle: "Últimos 12 meses",
        columns: [
          { key: "mes", label: "Mês", width: 20 }, { key: "concluidos", label: "Treinamentos concluídos", width: 14 }, { key: "horas", label: "Horas", width: 10 },
          { key: "certificados", label: "Certificados emitidos", width: 14 }, { key: "avaliacoes", label: "Avaliações realizadas", width: 14 }, { key: "aprovacao", label: "Taxa de aprovação (%)", width: 14 }, { key: "media", label: "Nota média (%)", width: 12 },
        ],
        rows,
      };
    }
    case "auditoria": {
      const logs = await db.auditLog.findMany({ where: { organizationId: p.orgId, ...(period(p) && { createdAt: period(p) }) }, include: { actor: { select: { name: true, email: true } } }, orderBy: { createdAt: "desc" }, take: 5000 });
      return {
        title: REPORT_TYPES.auditoria,
        columns: [{ key: "data", label: "Data/hora", width: 18 }, { key: "usuario", label: "Usuário", width: 26 }, { key: "acao", label: "Ação", width: 26 }, { key: "entidade", label: "Entidade", width: 18 }, { key: "id", label: "ID", width: 28 }, { key: "ip", label: "IP", width: 16 }],
        rows: logs.map((l) => ({ data: fmtDateTime(l.createdAt), usuario: l.actor ? `${l.actor.name} <${l.actor.email}>` : "sistema", acao: l.action, entidade: l.entity, id: l.entityId, ip: l.ip })),
      };
    }
  }
}

export async function reportToXlsx(r: Report, orgName: string): Promise<Buffer> {
  const wb = new ExcelJS.Workbook();
  wb.creator = "Industec + Segura Academy";
  wb.created = new Date();
  const ws = wb.addWorksheet(r.title.slice(0, 31).replace(/[\\/?*[\]:]/g, "-"));
  ws.addRow([`INDUSTEC + SEGURA ACADEMY — ${r.title}`]).font = { bold: true, size: 14, color: { argb: "FF003B73" } };
  ws.addRow([`${orgName} · gerado em ${fmtDateTime(new Date())}${r.subtitle ? ` · ${r.subtitle}` : ""}`]).font = { italic: true, color: { argb: "FF64748B" } };
  ws.addRow([]);
  const header = ws.addRow(r.columns.map((c) => c.label));
  header.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF003B73" } };
    cell.alignment = { vertical: "middle", wrapText: true };
  });
  r.columns.forEach((c, i) => (ws.getColumn(i + 1).width = c.width ?? 16));
  for (const row of r.rows) ws.addRow(r.columns.map((c) => row[c.key] ?? ""));
  ws.views = [{ state: "frozen", ySplit: 4 }];
  ws.autoFilter = { from: { row: 4, column: 1 }, to: { row: 4, column: r.columns.length } };
  return Buffer.from(await wb.xlsx.writeBuffer());
}

const safe = (s: string) => s.replace(/[^\x00-\xFF–—•]/g, "?");

export async function reportToPdf(r: Report, orgName: string): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(r.title);
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const logo = await pdf.embedPng(INDUSTEC_LOGO_PNG);
  const W = 841.89, H = 595.28, M = 30;
  const totalW = r.columns.reduce((s, c) => s + (c.width ?? 16), 0);
  const widths = r.columns.map((c) => ((c.width ?? 16) / totalW) * (W - 2 * M));
  const size = r.columns.length > 9 ? 6.5 : 7.5;
  const fit = (t: string, w: number, f = font) => {
    let s = safe(t);
    while (s.length > 1 && f.widthOfTextAtSize(s, size) > w - 6) s = s.slice(0, -2) + "…";
    return s;
  };
  let page = pdf.addPage([W, H]);
  let y = 0;
  let pageNo = 0;
  const newPage = () => {
    if (pageNo > 0) page = pdf.addPage([W, H]);
    pageNo++;
    page.drawRectangle({ x: 0, y: H - 6, width: W, height: 6, color: rgb(0, 0.23, 0.45) });
    page.drawImage(logo, { x: M, y: H - 46, width: 90, height: 32 });
    page.drawText(safe(r.title), { x: M + 100, y: H - 28, size: 13, font: bold, color: rgb(0, 0.23, 0.45) });
    page.drawText(safe(`${orgName} · gerado em ${fmtDateTime(new Date())}${r.subtitle ? ` · ${r.subtitle}` : ""}`), { x: M + 100, y: H - 42, size: 8, font, color: rgb(0.4, 0.45, 0.5) });
    page.drawText(`Página ${pageNo}`, { x: W - M - 40, y: 16, size: 7, font, color: rgb(0.5, 0.5, 0.5) });
    y = H - 66;
    page.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 16, color: rgb(0, 0.23, 0.45) });
    let x = M;
    r.columns.forEach((c, i) => {
      page.drawText(fit(c.label, widths[i], bold), { x: x + 3, y, size, font: bold, color: rgb(1, 1, 1) });
      x += widths[i];
    });
    y -= 16;
  };
  newPage();
  if (!r.rows.length) page.drawText("Nenhum registro encontrado.", { x: M, y: y - 10, size: 9, font });
  r.rows.forEach((row, idx) => {
    if (y < 34) newPage();
    if (idx % 2 === 0) page.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 14, color: rgb(0.96, 0.97, 0.97) });
    let x = M;
    r.columns.forEach((c, i) => {
      const v = row[c.key];
      page.drawText(fit(v === null || v === undefined ? "—" : String(v), widths[i]), { x: x + 3, y, size, font, color: rgb(0.15, 0.2, 0.27) });
      x += widths[i];
    });
    y -= 14;
  });
  return Buffer.from(await pdf.save());
}
