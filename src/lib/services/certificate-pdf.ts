import "server-only";
import { INDUSTEC_LOGO_PNG } from "@/lib/brand-logo";
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import QRCode from "qrcode";
import { fmtDate, fmtHours } from "@/lib/domain/format";

const NAVY = rgb(0, 0x3b / 255, 0x73 / 255);
const GREEN = rgb(0x78 / 255, 0xbe / 255, 0x20 / 255);
const GRAY = rgb(0.38, 0.42, 0.47);
const LIGHT = rgb(0xf4 / 255, 0xf6 / 255, 0xf8 / 255);

/** As fontes padrão do PDF usam WinAnsi: substitui caracteres fora desse conjunto. */
function safe(s: string): string {
  return s
    .replace(/[≥]/g, ">=")
    .replace(/[≤]/g, "<=")
    .replace(/[‐-‒]/g, "-")
    .replace(/[^\x00-\xFF–—‘’“”•…€]/g, "?");
}

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const para of safe(text).split(/\r?\n/)) {
    let line = "";
    for (const word of para.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) > maxWidth && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    lines.push(line);
  }
  return lines;
}

function centered(page: PDFPage, text: string, y: number, font: PDFFont, size: number, color = NAVY) {
  const t = safe(text);
  const w = font.widthOfTextAtSize(t, size);
  page.drawText(t, { x: (page.getWidth() - w) / 2, y, size, font, color });
}

export type CertificatePdfData = {
  code: string;
  holderName: string;
  holderDocMasked: string | null;
  courseCode: string;
  courseTitle: string;
  courseVersion: number;
  workloadHours: number | null;
  modality: string;
  syllabus: string | null;
  normativeReferences: string | null;
  instructorName: string | null;
  technicalResponsible: string | null;
  organizationName: string;
  startedAt: Date | null;
  completedAt: Date;
  issuedAt: Date;
  validUntil: Date | null;
  scorePercent: number | null;
  validationUrl: string;
};

const MODALITY: Record<string, string> = { EAD: "a distância (EAD)", PRESENCIAL: "presencial", SEMIPRESENCIAL: "semipresencial" };

export async function renderCertificatePdf(d: CertificatePdfData): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  pdf.setTitle(`Certificado ${d.code}`);
  pdf.setAuthor("Industec + Segura Academy");
  pdf.setSubject(d.courseTitle);
  pdf.setCreator("Industec + Segura Academy");
  pdf.setCreationDate(d.issuedAt);
  pdf.setModificationDate(d.issuedAt);

  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  const italic = await pdf.embedFont(StandardFonts.HelveticaOblique);
  const logo = await pdf.embedPng(INDUSTEC_LOGO_PNG);
  const qr = await pdf.embedPng(await QRCode.toBuffer(d.validationUrl, { margin: 1, width: 300, color: { dark: "#003B73", light: "#FFFFFF" } }));

  // ── Página 1 ──
  const page = pdf.addPage([841.89, 595.28]);
  const W = page.getWidth();
  const H = page.getHeight();
  page.drawRectangle({ x: 0, y: 0, width: W, height: H, color: rgb(1, 1, 1) });
  page.drawRectangle({ x: 0, y: H - 14, width: W, height: 14, color: NAVY });
  page.drawRectangle({ x: 0, y: H - 18, width: W, height: 4, color: GREEN });
  page.drawRectangle({ x: 0, y: 0, width: W, height: 8, color: NAVY });
  page.drawRectangle({ x: 24, y: 24, width: W - 48, height: H - 66, borderColor: rgb(0.85, 0.88, 0.91), borderWidth: 1 });

  const logoW = 150;
  page.drawImage(logo, { x: 48, y: H - 100, width: logoW, height: (logo.height / logo.width) * logoW });
  page.drawText("+ SEGURA ACADEMY", { x: 48 + logoW + 10, y: H - 70, size: 14, font: bold, color: GREEN });
  page.drawText(safe("Universidade Corporativa de SSMAQ"), { x: 48 + logoW + 10, y: H - 86, size: 9, font: regular, color: GRAY });
  const codeLabel = safe(`Nº ${d.code}`);
  page.drawText(codeLabel, { x: W - 48 - bold.widthOfTextAtSize(codeLabel, 10), y: H - 70, size: 10, font: bold, color: NAVY });

  centered(page, "CERTIFICADO DE CONCLUSÃO", H - 160, bold, 30);
  page.drawRectangle({ x: W / 2 - 40, y: H - 174, width: 80, height: 3, color: GREEN });
  centered(page, "Certificamos que", H - 210, regular, 13, GRAY);
  centered(page, d.holderName, H - 245, bold, 26);
  if (d.holderDocMasked) centered(page, `CPF ${d.holderDocMasked}`, H - 263, regular, 9, GRAY);

  const period = d.startedAt && fmtDate(d.startedAt) !== fmtDate(d.completedAt) ? `realizado de ${fmtDate(d.startedAt)} a ${fmtDate(d.completedAt)}` : `concluído em ${fmtDate(d.completedAt)}`;
  const workload = d.workloadHours ? `com carga horária de ${fmtHours(d.workloadHours)}, ` : "";
  const score = d.scorePercent !== null ? `, com aproveitamento de ${d.scorePercent.toLocaleString("pt-BR")}% na avaliação` : "";
  const body = `concluiu o treinamento "${d.courseTitle}" (${d.courseCode} · versão ${d.courseVersion}), ${workload}na modalidade ${MODALITY[d.modality] ?? d.modality}, ${period}${score}, promovido por ${d.organizationName}.`;
  let y = H - 295;
  for (const line of wrap(body, regular, 12.5, W - 220)) {
    centered(page, line, y, regular, 12.5, rgb(0.15, 0.2, 0.27));
    y -= 18;
  }
  if (d.validUntil) {
    centered(page, `Válido até ${fmtDate(d.validUntil)}`, y - 6, bold, 11, NAVY);
  }

  // Assinaturas (nomes) — registro de aceite consultável na validação
  const sigY = 118;
  const sig = (x: number, name: string | null, role: string) => {
    page.drawLine({ start: { x, y: sigY }, end: { x: x + 200, y: sigY }, thickness: 0.8, color: GRAY });
    const n = safe(name ?? "—");
    page.drawText(n, { x: x + (200 - bold.widthOfTextAtSize(n, 10)) / 2, y: sigY - 14, size: 10, font: bold, color: NAVY });
    const r = safe(role);
    page.drawText(r, { x: x + (200 - regular.widthOfTextAtSize(r, 8.5)) / 2, y: sigY - 26, size: 8.5, font: regular, color: GRAY });
  };
  if (d.technicalResponsible) {
    sig(70, d.instructorName, "Instrutor(a)");
    sig(300, d.technicalResponsible, "Responsável técnico");
  } else {
    sig(185, d.instructorName, "Instrutor(a)");
  }

  page.drawImage(qr, { x: W - 150, y: 56, width: 92, height: 92 });
  const v1 = "Verifique a autenticidade pelo QR Code ou em:";
  const v2 = safe(d.validationUrl.replace(/^https?:\/\//, ""));
  page.drawText(v1, { x: W - 58 - regular.widthOfTextAtSize(v1, 7), y: 44, size: 7, font: regular, color: GRAY });
  page.drawText(v2, { x: W - 58 - regular.widthOfTextAtSize(v2, 7), y: 34, size: 7, font: regular, color: NAVY });

  page.drawText(safe(`Emitido eletronicamente em ${fmtDate(d.issuedAt)} pela plataforma Industec + Segura Academy. Conteúdo programático no verso.`), {
    x: 48, y: 46, size: 7.5, font: italic, color: GRAY,
  });

  // ── Página 2: conteúdo programático ──
  const p2 = pdf.addPage([841.89, 595.28]);
  p2.drawRectangle({ x: 0, y: H - 14, width: W, height: 14, color: NAVY });
  p2.drawRectangle({ x: 0, y: H - 18, width: W, height: 4, color: GREEN });
  p2.drawText("CONTEÚDO PROGRAMÁTICO", { x: 48, y: H - 60, size: 16, font: bold, color: NAVY });
  p2.drawText(safe(`${d.courseCode} · ${d.courseTitle} · versão ${d.courseVersion}`), { x: 48, y: H - 78, size: 10, font: regular, color: GRAY });
  let y2 = H - 108;
  const col = W - 96;
  const section = (title: string, text: string | null) => {
    if (!text) return;
    p2.drawText(safe(title), { x: 48, y: y2, size: 10.5, font: bold, color: NAVY });
    y2 -= 15;
    for (const line of wrap(text, regular, 9.5, col)) {
      if (y2 < 110) return;
      p2.drawText(line, { x: 48, y: y2, size: 9.5, font: regular, color: rgb(0.15, 0.2, 0.27) });
      y2 -= 13;
    }
    y2 -= 10;
  };
  section("Conteúdo", d.syllabus ?? "Não informado.");
  section("Referências normativas", d.normativeReferences);

  p2.drawRectangle({ x: 40, y: 40, width: W - 80, height: 62, color: LIGHT });
  const note =
    "Este certificado comprova a conclusão do treinamento na plataforma, conforme os critérios de aprovação configurados para o curso. " +
    "A autorização ou habilitação para atividades regulamentadas depende do cumprimento integral dos requisitos legais aplicáveis " +
    "(incluindo carga horária, conteúdo, parte prática e responsável legalmente habilitado, quando exigidos) e de autorização formal do empregador.";
  let yn = 88;
  for (const line of wrap(note, italic, 8, W - 110)) {
    p2.drawText(line, { x: 52, y: yn, size: 8, font: italic, color: GRAY });
    yn -= 11;
  }

  return Buffer.from(await pdf.save({ useObjectStreams: false }));
}
