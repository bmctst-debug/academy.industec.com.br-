# INDUSTEC + SEGURA ACADEMY

> **Conhecimento que transforma. Capacitação que protege. Segurança que inspira.**

Plataforma LMS corporativa de **Saúde, Segurança, Meio Ambiente e Qualidade (SSMAQ)**: cursos com vídeo/PDF/texto, avaliações configuráveis, certificados automáticos com QR Code e validação pública, matriz de capacitação por função/contrato, indicadores, relatórios Excel/PDF, multiempresa, RBAC, auditoria e LGPD.

| Documento | Conteúdo |
|---|---|
| [docs/ARQUITETURA.md](docs/ARQUITETURA.md) | Fase 1: arquitetura, stack, autenticação, vídeos, certificados, assinatura, deploy, fases |
| [docs/MODELO-DE-DADOS.md](docs/MODELO-DE-DADOS.md) | Entidades, relacionamentos, regras de integridade |
| [docs/DEPLOY.md](docs/DEPLOY.md) | Publicação (Vercel + Supabase ou Docker/VPS), domínio, HTTPS, backup, monitoramento |
| [docs/SEGURANCA-LGPD.md](docs/SEGURANCA-LGPD.md) | Controles de segurança e privacidade implementados |
| [docs/INTEGRACOES.md](docs/INTEGRACOES.md) | Assinatura eletrônica, e-mail, WhatsApp, SCORM/xAPI, IA |
| [docs/STATUS.md](docs/STATUS.md) | Situação real de cada critério de aceitação (o que está pronto e o que falta) |

## Executar localmente

Pré-requisitos: Node.js 20+, PostgreSQL 14+ (ou Docker). `ffmpeg` é opcional (gera o vídeo demonstrativo no seed).

```bash
npm install
```

```bash
cp .env.example .env
```

Edite o `.env`: `DATABASE_URL`, e gere segredos com `openssl rand -hex 32` para `CRON_SECRET` e `DATA_ENCRYPTION_KEY`.

```bash
npx prisma migrate deploy
```

```bash
npm run db:seed
```

```bash
npm run dev
```

Acesse http://localhost:3000.

### Usuários de demonstração (empresa fictícia "Industec (DEMONSTRAÇÃO)")

Senha de todos: `Segura@2026demo` (altere com `SEED_PASSWORD`; em produção use `SEED_DEMO=false`).

| Perfil | E-mail |
|---|---|
| Superadministrador | superadmin@industec-academy.local |
| Administrador de SSMA | admin.ssma@demo.local |
| Gestor (contrato CT-DEMO-001) | gestor@demo.local |
| Instrutor | instrutor@demo.local |
| Auditor | auditor@demo.local |
| Colaborador | colaborador@demo.local |

A empresa de demonstração é marcada como `isDemo` e a interface exibe uma faixa **"AMBIENTE DE DEMONSTRAÇÃO"**. O seed também cria o **catálogo-base** (NR-01 … NR-35 e 23 temas de SSMA) **em rascunho, sem carga horária ou periodicidade presumidas** — o responsável técnico deve definir e validar antes de publicar.

## Scripts

| Comando | Ação |
|---|---|
| `npm run dev` / `build` / `start` | Desenvolvimento / build / produção |
| `npm run typecheck` | Verificação de tipos |
| `npm test` | Testes unitários (regras de progresso, prova, matriz, RBAC, LGPD) |
| `npm run test:e2e` | Testes E2E Playwright (fluxo do aluno até o certificado, isolamento multiempresa, escopo do gestor) |
| `npm run db:seed` | Superadmin + empresa demo + catálogo-base |
| `npm run backup` | Backup do banco + arquivos (`scripts/backup.sh`) |

## Estrutura

```
prisma/              schema.prisma, migrations (inclui triggers de imutabilidade), seed.ts
src/app/(public)/    landing, login, recuperação de senha, validação pública, privacidade
src/app/app/         área autenticada (painel, biblioteca, player, prova, certificados, matriz, turmas, relatórios, admin)
src/app/api/         progresso (heartbeat), assets (upload/streaming), certificados (PDF), relatórios, cron, health
src/lib/domain/      regras de negócio puras e testadas (progresso, avaliação, matriz, formatação/LGPD)
src/lib/services/    certificados (PDF+QR), conclusão, matriz, dashboard, relatórios, alertas de vencimento
src/lib/actions/     server actions (todas verificam sessão, permissão e organização)
src/lib/             auth (sessões), rbac, scope (isolamento), storage, audit, crypto, email, notify
tests/unit, tests/e2e
docs/
```
