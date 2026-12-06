# Fase 1 — Planejamento e arquitetura

## 1. Arquitetura recomendada

**Monólito modular full-stack** (Next.js App Router) sobre **PostgreSQL**, com armazenamento privado de arquivos e jobs agendados por HTTP.

```
Navegador (desktop/mobile)
   │  HTTPS
   ▼
Next.js (Node 20+)
 ├─ Páginas (React Server Components) ── leitura direta do banco, já filtrada por organização
 ├─ Server Actions ───────────────────── mutações: sessão + permissão (RBAC) + escopo + auditoria
 ├─ Route Handlers /api ─────────────── heartbeat de progresso, upload/streaming, PDF, relatórios, cron, health
 └─ Middleware ──────────────────────── barreira de sessão para /app
   │
   ├─ PostgreSQL (Prisma) — dados, triggers de imutabilidade (auditoria e certificados)
   ├─ Storage privado — local (VPS) ou Supabase Storage (bucket privado)
   └─ E-mail — console (dev) ou Resend (prod)
```

Por que monólito: uma equipe pequena, um deploy, uma base de código tipada ponta a ponta. As fronteiras (domain / services / actions / api) permitem extrair serviços depois (ex.: transcodificação de vídeo, IA) sem reescrever.

## 2. Stack

| Camada | Escolha | Motivo |
|---|---|---|
| Front + back | Next.js 15, React 19, TypeScript | SSR, Server Actions, um deploy |
| Estilo | Tailwind CSS 3 + componentes próprios | identidade Industec, sem "cara de template" |
| Banco | PostgreSQL 16 + Prisma 6 | relacional, migrations versionadas; compatível com Supabase |
| PDF | pdf-lib + qrcode | geração no servidor, sem browser headless |
| Excel | exceljs | planilhas com cabeçalho, filtros e painéis congelados |
| Gráficos | Recharts | interativos e responsivos |
| Testes | Vitest (unitário) + Playwright (E2E) | regras críticas + fluxos reais |

## 3. Banco de dados

Ver [MODELO-DE-DADOS.md](MODELO-DE-DADOS.md). Pontos principais: `Member` liga `User` ↔ `Organization` com um perfil por empresa; `CourseVersion` congela o conteúdo publicado; `Certificate` guarda um *snapshot* imutável; `AuditLog` é somente inserção (trigger).

## 4. Organização de pastas

Ver README. Regra: `src/lib/domain` não acessa banco nem rede (testável isoladamente); `services` orquestram banco/arquivos; `actions` e `api` são as únicas portas de entrada e sempre chamam `requireOrg(perm)` / `orgOrNull(perm)`.

## 5. Autenticação e autorização

- E-mail + senha (bcrypt custo 12), política mínima de 10 caracteres com letras e números.
- **Sessão no banco**: cookie `httpOnly`, `secure`, `sameSite=lax`; o token em claro nunca é salvo (apenas SHA-256). Expiração absoluta de 12 h e por inatividade de 2 h. Troca de senha encerra as demais sessões.
- Bloqueio após 5 falhas (15 min) + limitador por IP. Mensagem de erro genérica.
- Recuperação de senha por token de uso único (1 h). Cadastro pelo admin gera convite por e-mail (72 h) + senha temporária com troca obrigatória.
- **RBAC** em `src/lib/rbac.ts` (matriz perfil → permissões). **Escopo** em `src/lib/scope.ts`: tudo filtrado pela organização ativa; gestor vê apenas o próprio contrato; colaborador, apenas a si.
- Futuro: SSO corporativo (Azure AD/Google via OIDC) e MFA — a tabela `Session` já suporta.

## 6. Vídeos

- Upload em streaming (`PUT /api/assets`, até 1 GB) direto para o storage privado, com SHA-256.
- Reprodução por `GET /api/assets/:id` com **HTTP Range** (avançar/retomar sem baixar tudo), somente para quem está matriculado ou gerencia cursos da empresa; `Cache-Control: private, no-store`.
- Player com velocidade 0,75×–2×, legendas WebVTT, retomada da última posição.
- **Conclusão anti-burla**: heartbeat a cada 15 s; o servidor só aceita avanço compatível com o tempo real decorrido (máx. 2× + tolerância) e exige 90 % assistido.
- Escala futura: para volume alto, mover para **Mux, Cloudflare Stream ou Bunny Stream** (HLS adaptativo + URLs assinadas). O ponto de troca é `storage.ts` + o `src` do player.

## 7. Certificados

- Emitidos **automaticamente** quando: todas as aulas concluídas + aprovação na prova (se exigida) + prática registrada como APTO (se exigida).
- PDF A4 paisagem com marca, nome, curso/versão, carga horária, período, nota, validade, instrutor, responsável técnico, QR Code e conteúdo programático no verso.
- Código único `ISA-AAAA-XXXX-XXXX`, **hash SHA-256 do PDF** registrado e exibido na validação.
- O PDF é gravado no momento da emissão — a "segunda via" é o mesmo documento. Correção de dados gera **substituição** (antigo fica SUBSTITUÍDO, com vínculo ao novo). Cancelamento exige motivo. Tudo registrado em `CertificateEvent` e `AuditLog`; o banco bloqueia alteração do conteúdo (trigger).

## 8. Assinatura

- **Implementado**: aceite eletrônico simples na plataforma (participante e responsável técnico) com evidências — usuário, sessão autenticada, IP, user-agent, data/hora e hash do PDF.
- **Preparado**: interface `SignatureProvider` (`src/lib/signature/provider.ts`) para Clicksign, ZapSign, DocuSign ou ICP-Brasil.
- A plataforma **não** afirma validade ICP-Brasil e não simula assinatura criptográfica.

## 9. Deploy

Ver [DEPLOY.md](DEPLOY.md): (A) **Vercel + Supabase** (Postgres + Storage gerenciados) ou (B) **Docker Compose em VPS** (app + Postgres + volume de arquivos). HTTPS, domínio, backups, cron de vencimentos e monitoramento documentados.

## 10. Fases e entregáveis

| Fase | Entregáveis | Situação |
|---|---|---|
| 1 Planejamento | Este documento, modelo de dados, segurança | ✅ |
| 2 MVP | Login, usuários, perfis, CMS de cursos, biblioteca, vídeos/PDF/texto, avaliações, certificados + QR, validação, dashboard | ✅ |
| 3 Gestão corporativa | Multiempresa, contratos/projetos, matriz, vencimentos, relatórios Excel/PDF, notificações in-app, turmas e prática | ✅ (e-mail de notificações pendente) |
| 4 Avançado | Provedor de assinatura, WhatsApp/push, IA, SCORM/xAPI, analytics avançado | 🔜 estrutura preparada |
| 5 Produção | Testes, Docker, CI, backup/restauração, documentação | ✅ código · ⏳ publicação depende do domínio/contas da Industec |
