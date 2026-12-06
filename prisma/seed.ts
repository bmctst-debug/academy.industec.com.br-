/**
 * Seed da INDUSTEC + SEGURA ACADEMY.
 *
 * Cria:
 *  1. Superadministrador da plataforma (sempre).
 *  2. Empresa de DEMONSTRAÇÃO (isDemo = true, exibida com faixa de aviso), com usuários,
 *     estrutura, cursos de exemplo, matriz e histórico — TODOS OS DADOS SÃO FICTÍCIOS.
 *  3. Catálogo-base de cursos NR / SSMA em RASCUNHO, sem carga horária ou periodicidade
 *     presumidas (devem ser definidas e validadas pelo responsável técnico).
 *
 * Execução: npm run db:seed   (SEED_DEMO=false para pular a empresa de demonstração)
 * Senha padrão dos usuários de demonstração: SEED_PASSWORD (padrão abaixo).
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { PrismaClient, type CourseClassification } from "@prisma/client";
import bcrypt from "bcryptjs";
import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import { storage, storageKeyFor } from "../src/lib/storage";
import { recomputeEnrollment, issueCertificate } from "../src/lib/services/learning";
import { encrypt } from "../src/lib/crypto";

const db = new PrismaClient();
if ((process.env.VERCEL || process.env.NODE_ENV === "production") && !process.env.SEED_PASSWORD) {
  throw new Error("Defina SEED_PASSWORD (senha inicial forte) antes de executar o seed em produção.");
}
const PASSWORD = process.env.SEED_PASSWORD || "Segura@2026demo";
const SUPERADMIN_EMAIL = (process.env.SEED_SUPERADMIN_EMAIL ?? "superadmin@industec-academy.local").toLowerCase();

async function upsertUser(email: string, name: string, extra: { isSuperAdmin?: boolean } = {}) {
  const passwordHash = await bcrypt.hash(PASSWORD, 12);
  return db.user.upsert({ where: { email }, update: {}, create: { email, name, passwordHash, privacyAcceptedAt: new Date(), ...extra } });
}

async function putAsset(orgId: string, name: string, mime: string, buf: Buffer) {
  const key = storageKeyFor(orgId, name);
  const { size, sha256: hash } = await storage().put(key, buf, mime);
  return db.asset.create({ data: { organizationId: orgId, storageKey: key, mimeType: mime, sizeBytes: size, originalName: name, sha256: hash } });
}

async function demoPdf(): Promise<Buffer> {
  const pdf = await PDFDocument.create();
  const f = await pdf.embedFont(StandardFonts.Helvetica);
  const b = await pdf.embedFont(StandardFonts.HelveticaBold);
  const pages: [string, string[]][] = [
    ["Hierarquia de controles", ["1. Eliminação do perigo", "2. Substituição", "3. Controles de engenharia (proteções, enclausuramento)", "4. Controles administrativos (procedimentos, PT, sinalização)", "5. Equipamentos de Proteção Individual (EPI)", "", "Os EPIs são a última barreira: priorize medidas coletivas."]],
    ["Antes de iniciar a tarefa", ["- Conheço o procedimento e a APR da atividade?", "- A Permissão de Trabalho está liberada e válida?", "- As energias perigosas foram bloqueadas (LOTO)?", "- Tenho os EPIs adequados e em bom estado?", "- A área está isolada e sinalizada?", "", "Na dúvida, PARE e consulte o responsável. Direito de recusa."]],
  ];
  for (const [title, lines] of pages) {
    const p = pdf.addPage([842, 595]);
    p.drawRectangle({ x: 0, y: 555, width: 842, height: 40, color: rgb(0, 0.23, 0.45) });
    p.drawText("MATERIAL DEMONSTRATIVO - Industec + Segura Academy", { x: 30, y: 570, size: 12, font: b, color: rgb(1, 1, 1) });
    p.drawText(title, { x: 50, y: 480, size: 30, font: b, color: rgb(0, 0.23, 0.45) });
    lines.forEach((l, i) => p.drawText(l, { x: 60, y: 420 - i * 30, size: 18, font: f, color: rgb(0.15, 0.2, 0.27) }));
  }
  return Buffer.from(await pdf.save());
}

function demoVideo(): Buffer | null {
  try {
    const dir = mkdtempSync(path.join(tmpdir(), "isa-"));
    const out = path.join(dir, "demo.mp4");
    execFileSync("ffmpeg", [
      "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", "color=c=0x003B73:s=1280x720:d=24", "-f", "lavfi", "-i", "sine=frequency=440:duration=24",
      "-vf", "drawtext=text='VIDEO DEMONSTRATIVO':fontcolor=white:fontsize=56:x=(w-text_w)/2:y=h/2-60,drawtext=text='Percepcao de riscos - %{pts\\:hms}':fontcolor=0x78BE20:fontsize=36:x=(w-text_w)/2:y=h/2+20",
      "-af", "volume=0.05", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-c:a", "aac", "-shortest", "-movflags", "+faststart", "-y", out,
    ]);
    const buf = readFileSync(out);
    rmSync(dir, { recursive: true, force: true });
    return buf;
  } catch {
    return null;
  }
}

const VTT = `WEBVTT

00:00.000 --> 00:08.000
Este é um vídeo demonstrativo da plataforma.

00:08.000 --> 00:16.000
Substitua-o pelo vídeo oficial do treinamento.

00:16.000 --> 00:24.000
A conclusão exige assistir a pelo menos 90% do conteúdo.
`;

const CATALOG: { code: string; title: string; category: string; classification: CourseClassification; ref?: string }[] = [
  { code: "NR-01", title: "NR-01 — Gerenciamento de Riscos Ocupacionais (GRO/PGR)", category: "Segurança do Trabalho", classification: "REGULAMENTAR", ref: "NR-01" },
  { code: "NR-05", title: "NR-05 — CIPA", category: "Segurança do Trabalho", classification: "REGULAMENTAR", ref: "NR-05" },
  { code: "NR-06", title: "NR-06 — Equipamentos de Proteção Individual", category: "Segurança do Trabalho", classification: "REGULAMENTAR", ref: "NR-06" },
  { code: "NR-10", title: "NR-10 — Segurança em Instalações e Serviços em Eletricidade", category: "Segurança do Trabalho", classification: "REGULAMENTAR", ref: "NR-10" },
  { code: "NR-11", title: "NR-11 — Transporte, Movimentação, Armazenagem e Manuseio de Materiais", category: "Segurança do Trabalho", classification: "REGULAMENTAR", ref: "NR-11" },
  { code: "NR-12", title: "NR-12 — Segurança no Trabalho em Máquinas e Equipamentos", category: "Segurança do Trabalho", classification: "REGULAMENTAR", ref: "NR-12" },
  { code: "NR-18", title: "NR-18 — Segurança e Saúde no Trabalho na Indústria da Construção", category: "Segurança do Trabalho", classification: "REGULAMENTAR", ref: "NR-18" },
  { code: "NR-20", title: "NR-20 — Segurança com Inflamáveis e Combustíveis", category: "Segurança do Trabalho", classification: "REGULAMENTAR", ref: "NR-20" },
  { code: "NR-23", title: "NR-23 — Proteção Contra Incêndios", category: "Segurança do Trabalho", classification: "REGULAMENTAR", ref: "NR-23" },
  { code: "NR-26", title: "NR-26 — Sinalização de Segurança", category: "Segurança do Trabalho", classification: "REGULAMENTAR", ref: "NR-26" },
  { code: "NR-33", title: "NR-33 — Segurança e Saúde nos Trabalhos em Espaços Confinados", category: "Segurança do Trabalho", classification: "REGULAMENTAR", ref: "NR-33" },
  { code: "NR-35", title: "NR-35 — Trabalho em Altura", category: "Segurança do Trabalho", classification: "REGULAMENTAR", ref: "NR-35" },
  ...[
    ["SSMA-APR", "APR — Análise Preliminar de Riscos"], ["SSMA-PT", "Permissão de Trabalho"], ["SSMA-AR", "Análise de Riscos"], ["SSMA-LOTO", "Bloqueio e Etiquetagem (LOTO)"],
    ["SSMA-TQ", "Trabalho a Quente"], ["SSMA-TA", "Trabalho em Altura — Procedimentos Operacionais"], ["SSMA-EC", "Espaço Confinado — Procedimentos Operacionais"], ["SSMA-MC", "Movimentação de Cargas"],
    ["SSMA-ICA", "Segurança em Içamento"], ["SSMA-ESC", "Segurança em Escavações"], ["SSMA-AND", "Segurança em Andaimes"], ["SSMA-ELE", "Segurança em Atividades Elétricas"],
    ["SSMA-MEM", "Segurança em Montagem Eletromecânica"], ["SSMA-PA", "Prevenção de Acidentes"], ["SSMA-II", "Investigação de Incidentes"], ["SSMA-EMG", "Gestão de Emergências"],
    ["SSMA-AMB", "Proteção Ambiental"], ["SSMA-RES", "Gestão de Resíduos"], ["SSMA-CUL", "Cultura de Segurança"], ["SSMA-LID", "Liderança em SSMA"],
    ["SSMA-DR", "Direito de Recusa"], ["SSMA-PR", "Percepção de Riscos"], ["SSMA-CS", "Comportamento Seguro"],
  ].map(([code, title]) => ({ code, title, category: ["SSMA-AMB", "SSMA-RES"].includes(code) ? "Meio Ambiente" : ["SSMA-CUL", "SSMA-LID"].includes(code) ? "Liderança e Cultura" : "SSMA Industrial", classification: (["SSMA-CUL", "SSMA-DR", "SSMA-PR", "SSMA-CS"].includes(code) ? "CONSCIENTIZACAO" : "CAPACITACAO_INTERNA") as CourseClassification })),
];

async function seedCatalog(orgId: string) {
  for (const c of CATALOG) {
    if (await db.course.findFirst({ where: { organizationId: orgId, code: c.code } })) continue;
    await db.course.create({
      data: {
        organizationId: orgId, code: c.code, title: c.title, category: c.category, classification: c.classification,
        versions: {
          create: {
            version: 1,
            normativeReferences: c.ref ? `${c.ref} (Ministério do Trabalho e Emprego) — verificar a redação vigente antes da publicação.` : null,
            changeNotes: "Estrutura-base criada automaticamente. Conteúdo, carga horária, validade e critérios devem ser definidos e validados pelo responsável técnico.",
          },
        },
      },
    });
  }
}

async function main() {
  const superadmin = await upsertUser(SUPERADMIN_EMAIL, "Superadministrador", { isSuperAdmin: true });
  console.log(`✔ Superadmin: ${superadmin.email}`);

  if (process.env.SEED_DEMO === "false") {
    console.log("SEED_DEMO=false — empresa de demonstração não criada.");
    return;
  }
  if (await db.organization.findUnique({ where: { slug: "industec-demo" } })) {
    console.log("Empresa de demonstração já existe — nada a fazer.");
    return;
  }

  const org = await db.organization.create({ data: { name: "Industec (DEMONSTRAÇÃO)", slug: "industec-demo", isDemo: true } });
  const [unit] = await Promise.all([db.unit.create({ data: { organizationId: org.id, name: "Base Operacional (demo)", city: "—" } })]);
  const ct1 = await db.contract.create({ data: { organizationId: org.id, code: "CT-DEMO-001", name: "Montagem eletromecânica (demo)", client: "Cliente Demonstração A" } });
  const ct2 = await db.contract.create({ data: { organizationId: org.id, code: "CT-DEMO-002", name: "Manutenção industrial (demo)", client: "Cliente Demonstração B" } });
  const pj1 = await db.project.create({ data: { contractId: ct1.id, name: "Projeto Subestação (demo)" } });
  const depMont = await db.department.create({ data: { organizationId: org.id, name: "Montagem" } });
  const depMan = await db.department.create({ data: { organizationId: org.id, name: "Manutenção" } });
  await db.department.create({ data: { organizationId: org.id, name: "SSMA" } });
  const fnEle = await db.jobFunction.create({ data: { organizationId: org.id, name: "Eletricista montador", ghe: "GHE-DEMO-01", risks: "Choque elétrico, queda de altura (exemplo)" } });
  const fnMec = await db.jobFunction.create({ data: { organizationId: org.id, name: "Montador mecânico", ghe: "GHE-DEMO-02", risks: "Movimentação de cargas, prensamento (exemplo)" } });
  const fnEnc = await db.jobFunction.create({ data: { organizationId: org.id, name: "Encarregado de obra", ghe: "GHE-DEMO-03" } });

  const mk = async (email: string, name: string, role: "SSMA_ADMIN" | "MANAGER" | "INSTRUCTOR" | "EMPLOYEE" | "AUDITOR", extra: Record<string, unknown> = {}) => {
    const u = await upsertUser(email, name);
    return db.member.create({ data: { userId: u.id, organizationId: org.id, role, unitId: unit.id, ...extra } });
  };
  const admin = await mk("admin.ssma@demo.local", "Ana Ribeiro (demo)", "SSMA_ADMIN", { departmentId: (await db.department.findFirstOrThrow({ where: { organizationId: org.id, name: "SSMA" } })).id });
  await mk("gestor@demo.local", "Bruno Carvalho (demo)", "MANAGER", { contractId: ct1.id });
  const instrutor = await mk("instrutor@demo.local", "Carla Mendes (demo)", "INSTRUCTOR");
  await mk("auditor@demo.local", "Diego Fernandes (demo)", "AUDITOR");
  const cpf = "52998224725"; // CPF fictício de teste (dígitos válidos)
  const col1 = await mk("colaborador@demo.local", "Eduardo Lima Santos (demo)", "EMPLOYEE", { registration: "D-1001", jobFunctionId: fnEle.id, contractId: ct1.id, projectId: pj1.id, departmentId: depMont.id, cpfEncrypted: encrypt(cpf), cpfLast4: cpf.slice(-4) });
  const col2 = await mk("fernanda@demo.local", "Fernanda Souza (demo)", "EMPLOYEE", { registration: "D-1002", jobFunctionId: fnMec.id, contractId: ct1.id, departmentId: depMont.id });
  const col3 = await mk("gustavo@demo.local", "Gustavo Pereira (demo)", "EMPLOYEE", { registration: "D-1003", jobFunctionId: fnEle.id, contractId: ct2.id, departmentId: depMan.id });
  const col4 = await mk("helena@demo.local", "Helena Costa (demo)", "EMPLOYEE", { registration: "D-1004", jobFunctionId: fnEnc.id, contractId: ct2.id, departmentId: depMan.id });
  console.log("✔ Usuários de demonstração");

  // ── Curso completo de demonstração ──
  const pdfAsset = await putAsset(org.id, "hierarquia-de-controles-demo.pdf", "application/pdf", await demoPdf());
  const videoBuf = demoVideo();
  const videoAsset = videoBuf ? await putAsset(org.id, "video-demonstrativo.mp4", "video/mp4", videoBuf) : null;
  const vttAsset = videoAsset ? await putAsset(org.id, "legendas-demo.vtt", "text/vtt", Buffer.from(VTT)) : null;

  const pr = await db.course.create({
    data: {
      organizationId: org.id, code: "DEMO-PR01", title: "Percepção de Riscos e Comportamento Seguro (demonstração)", category: "SSMA Industrial", classification: "CONSCIENTIZACAO", status: "PUBLISHED", selfEnroll: true,
      versions: {
        create: {
          version: 1, status: "PUBLISHED", publishedAt: new Date(),
          objective: "Desenvolver a percepção de riscos no ambiente industrial e reforçar atitudes de comportamento seguro. CURSO DEMONSTRATIVO — conteúdo ilustrativo para avaliação da plataforma.",
          targetAudience: "Todos os colaboradores de campo.", prerequisites: "Nenhum.", workloadHours: 2, modality: "EAD",
          syllabus: "1. Perigo x risco\n2. Hierarquia de controles\n3. Comportamento seguro e direito de recusa\n4. Antes de iniciar a tarefa",
          normativeReferences: "Material demonstrativo. Em produção, referenciar NR-01 (GRO/PGR) e procedimentos internos aplicáveis.",
          instructorName: "Carla Mendes (demo)", technicalResponsible: "Responsável Técnico (demo) — registro fictício", validityMonths: 12,
          passingScore: 70, maxAttempts: 3, timeLimitMinutes: 15, shuffleQuestions: true, shuffleOptions: true, requiresAssessment: true,
          approvalCriteria: "Concluir todas as aulas e obter nota mínima de 70% na avaliação final.",
          modules: {
            create: [
              {
                title: "Fundamentos", order: 1,
                lessons: {
                  create: [
                    { title: "Perigo, risco e percepção", type: "TEXT", order: 1, minSeconds: 30, body: "## Perigo x risco\n\n**Perigo** é a fonte com potencial de causar dano (energia elétrica, carga suspensa, altura).\n\n**Risco** é a combinação da probabilidade de o dano ocorrer com a sua gravidade.\n\n## Por que a percepção falha?\n\n- Rotina e excesso de confiança\n- Pressa e pressão por prazo\n- Fadiga e distrações\n- Mudanças não comunicadas no cenário\n\n*Conteúdo demonstrativo.*" },
                    ...(videoAsset ? [{ title: "Vídeo: o olhar atento em campo", type: "VIDEO" as const, order: 2, assetId: videoAsset.id, captionsAssetId: vttAsset!.id, durationSeconds: 24, minSeconds: 0 }] : []),
                  ],
                },
              },
              {
                title: "Controles e atitudes", order: 2,
                lessons: {
                  create: [
                    { title: "Hierarquia de controles (PDF)", type: "PDF", order: 1, assetId: pdfAsset.id, minSeconds: 30, body: "Leia o material e observe a ordem de prioridade das medidas de controle." },
                    { title: "Comportamento seguro e direito de recusa", type: "TEXT", order: 2, minSeconds: 30, body: "## Comportamento seguro\n\nComportamento seguro é escolher, a cada tarefa, a forma de trabalho que controla os riscos — mesmo quando ninguém está olhando.\n\n## Direito de recusa\n\nDiante de risco grave e iminente, o trabalhador pode interromper a atividade e comunicar imediatamente a liderança.\n\n- Pare\n- Avalie\n- Comunique\n- Só retome com o risco controlado\n\n*Conteúdo demonstrativo.*" },
                  ],
                },
              },
            ],
          },
          questions: {
            create: [
              { type: "MULTIPLE_CHOICE", order: 1, statement: "Qual alternativa define corretamente RISCO?", explanation: "Risco combina probabilidade e gravidade do dano; perigo é a fonte.", options: { create: [{ text: "A fonte com potencial de causar dano", order: 1 }, { text: "A combinação da probabilidade de ocorrência com a gravidade do dano", isCorrect: true, order: 2 }, { text: "O equipamento de proteção utilizado", order: 3 }, { text: "O acidente já ocorrido", order: 4 }] } },
              { type: "MULTIPLE_CHOICE", order: 2, statement: "Na hierarquia de controles, qual medida deve ser priorizada?", explanation: "Eliminar o perigo é a medida mais eficaz; EPI é a última barreira.", options: { create: [{ text: "Uso de EPI", order: 1 }, { text: "Sinalização", order: 2 }, { text: "Eliminação do perigo", isCorrect: true, order: 3 }, { text: "Treinamento", order: 4 }] } },
              { type: "TRUE_FALSE", order: 3, statement: "O EPI é a primeira e principal medida de controle de riscos.", explanation: "Falso: o EPI é a última barreira, após medidas coletivas e administrativas.", options: { create: [{ text: "Verdadeiro", order: 1 }, { text: "Falso", isCorrect: true, order: 2 }] } },
              { type: "SITUATIONAL", order: 4, scenario: "Você chega ao local de trabalho e percebe que o painel elétrico a ser manutenido não está com bloqueio e etiqueta aplicados, embora a PT esteja liberada.", statement: "Qual é a conduta correta?", explanation: "Sem bloqueio de energias perigosas não há condição segura: pare e comunique.", options: { create: [{ text: "Iniciar com cuidado redobrado", order: 1 }, { text: "Parar, não iniciar a atividade e comunicar a liderança", isCorrect: true, order: 2 }, { text: "Aplicar o próprio cadeado e começar sem avisar", order: 3 }, { text: "Pedir a um colega que vigie o painel", order: 4 }] } },
              { type: "TRUE_FALSE", order: 5, statement: "Rotina e excesso de confiança podem reduzir a percepção de riscos.", explanation: "Verdadeiro: a familiaridade com a tarefa tende a mascarar perigos.", options: { create: [{ text: "Verdadeiro", isCorrect: true, order: 1 }, { text: "Falso", order: 2 }] } },
              { type: "MULTIPLE_CHOICE", order: 6, statement: "Diante de risco grave e iminente, o trabalhador deve:", explanation: "O direito de recusa permite interromper a atividade e comunicar a liderança.", options: { create: [{ text: "Concluir rapidamente a tarefa", order: 1 }, { text: "Interromper a atividade e comunicar imediatamente", isCorrect: true, order: 2 }, { text: "Aguardar o fim do turno", order: 3 }, { text: "Registrar o fato apenas no relatório mensal", order: 4 }] } },
            ],
          },
        },
      },
    },
    include: { versions: { include: { modules: { include: { lessons: true } } } } },
  });

  // ── Curso com exigência de prática ──
  const apr = await db.course.create({
    data: {
      organizationId: org.id, code: "DEMO-APR01", title: "APR na prática (demonstração)", category: "SSMA Industrial", classification: "PRATICO", status: "PUBLISHED",
      versions: {
        create: {
          version: 1, status: "PUBLISHED", publishedAt: new Date(), workloadHours: 4, modality: "SEMIPRESENCIAL", validityMonths: 24,
          objective: "Elaborar e revisar Análises Preliminares de Riscos. CURSO DEMONSTRATIVO.", syllabus: "1. Etapas da tarefa\n2. Perigos e riscos\n3. Medidas de controle\n4. Exercício prático supervisionado",
          instructorName: "Carla Mendes (demo)", requiresAssessment: true, requiresPractical: true, practicalRequirements: "Elaborar uma APR real de campo sob supervisão do instrutor.", passingScore: 70, maxAttempts: 2,
          modules: { create: [{ title: "Teoria", order: 1, lessons: { create: [{ title: "Como estruturar uma APR", type: "TEXT", order: 1, minSeconds: 30, body: "## Estrutura da APR\n\n- Divida a tarefa em etapas\n- Para cada etapa, identifique perigos e riscos\n- Defina medidas de controle e responsáveis\n\n*Conteúdo demonstrativo.*" }] } }] },
          questions: { create: [
            { type: "MULTIPLE_CHOICE", order: 1, statement: "A APR deve ser elaborada:", explanation: "A APR antecede a execução e envolve quem executa.", options: { create: [{ text: "Antes do início da tarefa, com a equipe executante", isCorrect: true, order: 1 }, { text: "Após a conclusão do serviço", order: 2 }, { text: "Somente após um acidente", order: 3 }] } },
            { type: "TRUE_FALSE", order: 2, statement: "Mudanças no cenário exigem revisão da APR.", options: { create: [{ text: "Verdadeiro", isCorrect: true, order: 1 }, { text: "Falso", order: 2 }] } },
          ] },
        },
      },
    },
  });
  console.log(`✔ Cursos de demonstração (vídeo ${videoAsset ? "gerado com ffmpeg" : "não gerado — ffmpeg indisponível"})`);

  await seedCatalog(org.id);
  console.log(`✔ Catálogo-base: ${CATALOG.length} cursos em rascunho`);

  // ── Matriz ──
  await db.trainingRequirement.createMany({
    data: [
      { organizationId: org.id, jobFunctionId: fnEle.id, courseId: pr.id, mandatory: true, periodicityMonths: 12, basis: "Exemplo: procedimento interno de SSMA (demo)", validatedBy: "Ana Ribeiro (demo)" },
      { organizationId: org.id, jobFunctionId: fnMec.id, courseId: pr.id, mandatory: true, periodicityMonths: 12, basis: "Exemplo (demo)" },
      { organizationId: org.id, jobFunctionId: fnEnc.id, courseId: pr.id, mandatory: true, basis: "Exemplo (demo)" },
      { organizationId: org.id, jobFunctionId: fnEnc.id, courseId: apr.id, mandatory: true, basis: "Exemplo: requisito contratual (demo)" },
      { organizationId: org.id, jobFunctionId: fnEle.id, courseId: apr.id, contractId: ct1.id, mandatory: false, basis: "Recomendado no contrato CT-DEMO-001 (demo)" },
    ],
  });

  // ── Histórico demonstrativo: colaborador 3 concluiu o curso (progresso + prova aprovada) ──
  const v = pr.versions[0];
  const lessons = v.modules.flatMap((m) => m.lessons);
  const enr = await db.enrollment.create({ data: { memberId: col3.id, versionId: v.id, assignedById: admin.id, status: "IN_PROGRESS", startedAt: new Date(Date.now() - 3 * 86400000) } });
  for (const l of lessons) {
    await db.lessonProgress.create({ data: { enrollmentId: enr.id, lessonId: l.id, secondsSpent: 120, maxPosition: l.durationSeconds ?? 0, lastPosition: l.durationSeconds ?? 0, completedAt: new Date(Date.now() - 2 * 86400000) } });
  }
  const qs = await db.question.findMany({ where: { versionId: v.id }, include: { options: true } });
  const att = await db.assessmentAttempt.create({ data: { enrollmentId: enr.id, number: 1, layout: qs.map((q) => ({ questionId: q.id, optionIds: q.options.map((o) => o.id) })), submittedAt: new Date(), scorePercent: 83.33, passed: true } });
  await db.attemptAnswer.createMany({ data: qs.map((q, i) => ({ attemptId: att.id, questionId: q.id, optionId: (i === 0 ? q.options.find((o) => !o.isCorrect) : q.options.find((o) => o.isCorrect))!.id, correct: i !== 0 })) });
  await recomputeEnrollment(enr.id, instrutor.userId);

  // Colaborador 4: concluído no passado (certificado próximo do vencimento — demonstra alertas)
  const old = await db.enrollment.create({ data: { memberId: col4.id, versionId: v.id, status: "COMPLETED", startedAt: new Date(Date.now() - 350 * 86400000), completedAt: new Date(Date.now() - 345 * 86400000) } });
  await issueCertificate(old.id, admin.userId);

  // Pendências atribuídas
  for (const m of [col1, col2]) {
    const e = await db.enrollment.create({ data: { memberId: m.id, versionId: v.id, assignedById: admin.id, dueDate: new Date(Date.now() + 15 * 86400000) } });
    const u = await db.member.findUniqueOrThrow({ where: { id: m.id } });
    await db.notification.create({ data: { organizationId: org.id, userId: u.userId, type: "COURSE_ASSIGNED", title: `Novo treinamento atribuído: ${pr.title}`, link: `/app/aprender/${e.id}` } });
  }
  console.log("✔ Matriz, matrículas e certificados de demonstração");

  console.log(`\nAcesso (senha de todos: ${PASSWORD})`);
  console.table([
    ["Superadmin", SUPERADMIN_EMAIL], ["Admin SSMA", "admin.ssma@demo.local"], ["Gestor (CT-DEMO-001)", "gestor@demo.local"], ["Instrutor", "instrutor@demo.local"],
    ["Auditor", "auditor@demo.local"], ["Colaborador", "colaborador@demo.local"],
  ]);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
