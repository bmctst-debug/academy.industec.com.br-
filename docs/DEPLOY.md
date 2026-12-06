# Deploy em produção

## Variáveis de ambiente

Ver `.env.example`. Obrigatórias: `DATABASE_URL`, `APP_URL` (domínio público, usado no QR Code), `CRON_SECRET`, `DATA_ENCRYPTION_KEY` (32 bytes hex — **guarde em cofre; sem ela os CPFs não podem ser lidos**). Nunca exponha `SUPABASE_SERVICE_ROLE_KEY`/`RESEND_API_KEY` no frontend (o código só as usa no servidor).

## Opção A — Vercel + Supabase (gerenciado, recomendado)

Tempo estimado: 40–60 minutos. Custo inicial: planos gratuitos (avalie Supabase Pro e Vercel Pro para uso corporativo — backups diários, mais armazenamento e SLA).

### Passo 1 — GitHub
1. Crie uma conta em https://github.com (se não tiver) e um repositório **privado**, ex.: `industec-academy`.
2. Envie o código para ele (o Claude pode fazer isso se o GitHub estiver conectado em https://claude.ai/connect-github).

### Passo 2 — Supabase (banco de dados e arquivos)
1. https://supabase.com → *New project*. Nome: `industec-academy`. Região: **South America (São Paulo)**. Defina e **guarde a senha do banco**.
2. *Project Settings → Database → Connection string*:
   - **Transaction pooler** (porta **6543**) → será o `DATABASE_URL`. Acrescente ao final: `?pgbouncer=true&connection_limit=1`
   - **Session pooler / Direct** (porta **5432**) → será o `DIRECT_URL`.
   Substitua `[YOUR-PASSWORD]` pela senha do banco.
3. *Storage → New bucket*: nome `academy-private`, **Public: desligado**.
4. *Project Settings → API*: copie a **Project URL** (`SUPABASE_URL`) e a chave **service_role** (`SUPABASE_SERVICE_ROLE_KEY` — secreta, nunca compartilhe).

### Passo 3 — Vercel (hospedagem)
1. https://vercel.com → entre com o GitHub → *Add New → Project* → importe o repositório. O `vercel.json` já define o build (migrations + seed + build), a região São Paulo e o cron diário de vencimentos.
2. Em *Environment Variables*, cadastre:

| Variável | Valor |
|---|---|
| `DATABASE_URL` | string do pooler (6543) + `?pgbouncer=true&connection_limit=1` |
| `DIRECT_URL` | string da conexão 5432 |
| `APP_URL` | `https://academy.industec.com.br` (o domínio definitivo — vai nos QR Codes) |
| `CRON_SECRET` | código aleatório de 64 caracteres¹ |
| `DATA_ENCRYPTION_KEY` | outro código aleatório de 64 caracteres¹ — **guarde uma cópia em local seguro** |
| `STORAGE_DRIVER` | `supabase` |
| `SUPABASE_URL` | Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | chave service_role |
| `SUPABASE_BUCKET` | `academy-private` |
| `SEED_PASSWORD` | senha inicial forte do superadministrador |
| `SEED_SUPERADMIN_EMAIL` | seu e-mail |
| `SEED_DEMO` | `true` para ter a empresa de demonstração (pode desativá-la depois em *Empresas*) ou `false` |
| `EMAIL_DRIVER` | `console` por enquanto; `resend` quando configurar o Passo 5 |

¹ Gere em https://www.random.org/strings/ ou no terminal: `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`.

3. Clique em **Deploy**. Ao terminar, acesse a URL `*.vercel.app` e entre com `SEED_SUPERADMIN_EMAIL` / `SEED_PASSWORD`. **Troque a senha** em *Minha conta*.

### Passo 4 — Domínio próprio
1. Vercel → *Project → Settings → Domains* → adicione `academy.industec.com.br`.
2. No painel DNS do domínio `industec.com.br` (Registro.br, Cloudflare, Locaweb…), crie o registro indicado pela Vercel — normalmente **CNAME** `academy` → `cname.vercel-dns.com`.
3. O HTTPS é emitido automaticamente em alguns minutos. Confirme que `APP_URL` está com esse domínio e faça *Redeploy*.

### Passo 5 — E-mail (recuperação de senha e convites)
1. https://resend.com → adicione o domínio `industec.com.br` e crie os registros DNS (SPF/DKIM) indicados.
2. Na Vercel: `EMAIL_DRIVER=resend`, `RESEND_API_KEY=<chave>`, `EMAIL_FROM="Industec + Segura Academy <nao-responda@industec.com.br>"` → *Redeploy*.
   Até isso estar pronto, cadastre usuários pelo admin: a senha temporária aparece na tela no momento do cadastro.

### Observações
- Vídeos e PDFs são enviados pelo navegador **direto ao Supabase** (URL assinada) e reproduzidos por links temporários gerados após checar a permissão — não passam pelo limite de tamanho da Vercel.
- O limitador de tentativas de login é por instância; para muitos acessos simultâneos, considere Upstash Redis.

## Opção B — Docker Compose em VPS (servidor próprio)

```bash
cp .env.example .env   # ajuste APP_URL, segredos e POSTGRES_PASSWORD
docker compose up -d --build
docker compose exec app node node_modules/prisma/build/index.js migrate deploy
```

Seed inicial: rode `SEED_DEMO=false npm run db:seed` a partir de uma máquina com acesso ao banco.

- **HTTPS/domínio**: coloque Caddy ou Nginx na frente (`academy.seudominio.com.br { reverse_proxy localhost:3000 }` no Caddy emite o certificado automaticamente).
- **Cron**: `0 9 * * * curl -fsS -H "Authorization: Bearer $CRON_SECRET" https://academy.seudominio.com.br/api/cron/expirations`.

## Backups

- `scripts/backup.sh`: `pg_dump` (formato custom) + `tar` do storage + `SHA256SUMS`, com retenção (`RETENTION_DAYS`). Agende diariamente e **copie para fora do servidor** (S3/B2/Azure).
- `scripts/restore.sh`: restauração. Teste a restauração mensalmente em ambiente separado.
- No Supabase, habilite também os backups gerenciados / PITR do plano.

## Monitoramento e logs

- `GET /api/health` (verifica o banco) — use em UptimeRobot/Better Stack.
- Logs: stdout do Node (Vercel Logs ou `docker compose logs`). Para erros de aplicação, integrar Sentry (`@sentry/nextjs`).
- Trilha funcional: `/app/auditoria` (exportável em Excel).

## Checklist de go-live

- [ ] `SEED_DEMO=false` e senha do superadmin trocada
- [ ] `DATA_ENCRYPTION_KEY` armazenada em cofre
- [ ] `APP_URL` com o domínio definitivo (QR Codes dependem dele)
- [ ] Backups agendados e restauração testada
- [ ] Cron de vencimentos ativo
- [ ] E-mail transacional (Resend) com domínio verificado (SPF/DKIM)
- [ ] Política de privacidade revisada pelo jurídico/DPO
- [ ] Conteúdos, cargas horárias e periodicidades validados pelo responsável técnico
