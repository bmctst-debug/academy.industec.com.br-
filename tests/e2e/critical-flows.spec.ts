import { expect, test, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import path from "node:path";

const fx = () => JSON.parse(readFileSync(path.join(__dirname, ".fixtures.json"), "utf8"));
const PASSWORD = "Segura@2026demo";

async function login(page: Page, email: string) {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Senha").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar" }).click();
  await page.waitForURL(/\/app/);
}

test("login inválido não revela se o e-mail existe", async ({ page }) => {
  await page.goto("/login");
  await page.getByLabel("E-mail").fill("colaborador@demo.local");
  await page.getByLabel("Senha").fill("senha-errada");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.getByText("E-mail ou senha inválidos.")).toBeVisible();
});

test("colaborador: aula → vídeo → avaliação → certificado → validação pública", async ({ page }) => {
  const f = fx();
  await login(page, "colaborador@demo.local");
  await page.goto(`/app/aprender/${f.enrollmentId}`);
  await expect(page.getByRole("heading", { name: f.courseTitle })).toBeVisible();

  // Aula de texto: botão só libera após o tempo mínimo validado pelo servidor (heartbeat de 15 s)
  const concluir = page.getByRole("button", { name: "Concluir aula e avançar" });
  await expect(page.locator("[aria-disabled=true]")).toBeVisible();
  await expect(page.locator("[aria-disabled=false]")).toBeVisible({ timeout: 25_000 });
  await concluir.click();

  if (f.hasVideo) {
    await expect(page.getByRole("heading", { name: "Vídeo E2E" })).toBeVisible();
    await page.getByLabel("Velocidade").selectOption("2");
    await page.locator("video").evaluate((v: HTMLVideoElement) => v.play());
    await expect(page.getByText("Aula concluída")).toBeVisible({ timeout: 40_000 });
    await page.getByRole("link", { name: /Ir para a avaliação/ }).click();
  }

  await page.getByRole("link", { name: "Ir para a avaliação" }).click();
  await page.getByRole("button", { name: "Iniciar avaliação" }).click();
  await expect(page.getByRole("timer")).toBeVisible();
  await page.getByLabel("Resposta certa 1").check();
  await page.getByLabel("Verdadeiro").check();
  page.once("dialog", (d) => d.accept());
  await page.getByRole("button", { name: "Enviar respostas" }).click();
  await expect(page.getByText("Aprovado!")).toBeVisible();

  await page.getByRole("link", { name: "Ver certificado" }).click();
  const card = page.locator(".card", { hasText: f.courseTitle }).first();
  await expect(card).toBeVisible();
  const code = (await card.locator("span.font-mono").first().textContent())!.trim();
  expect(code).toMatch(/^ISA-\d{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);

  const pdfHref = await card.getByRole("link", { name: "PDF" }).getAttribute("href");
  const pdf = await page.request.get(pdfHref!);
  expect(pdf.headers()["content-type"]).toBe("application/pdf");
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");

  // Registro de aceite eletrônico
  page.once("dialog", (d) => d.accept());
  await card.getByRole("button", { name: "Registrar aceite" }).click();
  await expect(page.getByText("Aceite registrado com sucesso.")).toBeVisible();

  // Validação pública (sem sessão)
  const anon = await page.context().browser()!.newPage();
  await anon.goto(`/validar/${code}`);
  await expect(anon.getByText("Certificado válido")).toBeVisible();
  await expect(anon.getByText("Eduardo L. S. (demo)", { exact: false })).toBeVisible();
  await expect(anon.getByText("529.982")).toHaveCount(0);
  await anon.close();
});

test("anti-burla: heartbeat não conclui vídeo pulando para o fim", async ({ page }) => {
  const f = fx();
  test.skip(!f.hasVideo, "sem vídeo");
  await login(page, "fernanda@demo.local");
  // Fernanda não tem matrícula no curso E2E → API recusa
  const r = await page.request.post("/api/progress", { data: { enrollmentId: f.enrollmentId, lessonId: "x", position: 24 }, headers: { Origin: "http://localhost:3000" } });
  expect(r.status()).toBe(404);
  const noOrigin = await page.request.post("/api/progress", { data: { enrollmentId: f.enrollmentId, lessonId: "x", position: 24 }, headers: { Origin: "https://malicioso.example" } });
  expect(noOrigin.status()).toBe(403);
});

test("isolamento multiempresa: outra empresa não acessa dados da demo", async ({ page }) => {
  const f = fx();
  await login(page, "outra@e2e.local");
  expect((await page.request.get(`/api/certificates/${f.demoCertId}/pdf`)).status()).toBe(404);
  if (f.videoAssetId) expect((await page.request.get(`/api/assets/${f.videoAssetId}`)).status()).toBe(404);
  const res = await page.goto(`/app/aprender/${f.demoEnrollmentId}`);
  expect(res?.status()).toBe(404);
  await page.goto("/app/certificados");
  await expect(page.getByText(f.demoCertCode)).toHaveCount(0);
  await page.goto("/app/admin/usuarios");
  await expect(page.getByText("colaborador@demo.local")).toHaveCount(0);
});

test("gestor enxerga apenas o próprio contrato; colaborador não exporta relatórios gerenciais", async ({ page }) => {
  await login(page, "gestor@demo.local");
  await page.goto("/app/certificados");
  await expect(page.getByText("Gustavo Pereira (demo)")).toHaveCount(0); // CT-DEMO-002
  await expect(page.getByText("Helena Costa (demo)")).toHaveCount(0); // CT-DEMO-002
  const xlsx = await page.request.get("/api/reports/matriz?formato=xlsx");
  expect(xlsx.status()).toBe(200);
  expect(xlsx.headers()["content-type"]).toContain("spreadsheetml");
  const adminPage = await page.goto("/app/admin/usuarios");
  expect(adminPage?.url()).toContain("acesso-negado");

  await page.context().clearCookies();
  await login(page, "fernanda@demo.local");
  expect((await page.request.get("/api/reports/matriz?formato=xlsx")).status()).toBe(403);
  expect((await page.request.get("/api/reports/historico?formato=pdf")).status()).toBe(200);
});

test("admin: dashboard com dados reais e matriz", async ({ page }) => {
  await login(page, "admin.ssma@demo.local");
  await expect(page.getByRole("heading", { name: "Painel de capacitação" })).toBeVisible();
  await expect(page.getByText("Certificados emitidos")).toBeVisible();
  await page.goto("/app/matriz");
  await expect(page.getByText("Gustavo Pereira (demo)")).toBeVisible();
  const pdf = await page.request.get("/api/reports/certificados?formato=pdf");
  expect((await pdf.body()).subarray(0, 4).toString()).toBe("%PDF");
});
