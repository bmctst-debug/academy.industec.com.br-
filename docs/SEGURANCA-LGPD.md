# Segurança e LGPD

## Controles implementados

| Tema | Implementação |
|---|---|
| Senhas | bcrypt (custo 12); política mínima; troca obrigatória para senha temporária |
| Sessões | token aleatório 256 bits, armazenado só como SHA-256; cookie httpOnly/secure/sameSite; expiração absoluta 12 h e ociosa 2 h; logout invalida no servidor |
| Força bruta | bloqueio de conta após 5 falhas (15 min) + limite por IP em login, recuperação e validação pública |
| Enumeração | mensagens genéricas no login e na recuperação de senha |
| CSRF | Server Actions com verificação de origem do Next.js; rotas `POST/PUT` exigem `Origin` igual ao host |
| XSS | React escapa saída; markdown próprio escapa HTML (testado); CSP restritiva |
| Cabeçalhos | CSP, HSTS, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy |
| Autorização | RBAC por permissão + escopo por organização/contrato em todas as consultas |
| Multiempresa | filtros por `organizationId` em todas as entradas; testes E2E de acesso cruzado |
| Arquivos | storage privado (fora de `/public`), entrega autenticada, tipos e tamanhos permitidos, hash SHA-256 |
| Dados pessoais | CPF criptografado (AES-256-GCM), exibido apenas mascarado; validação pública mostra nome parcial e nenhum documento |
| Auditoria | `AuditLog` somente inserção (trigger), com IP; exportável |
| Integridade de certificados | snapshot imutável (trigger), hash do PDF, histórico de eventos |
| Segredos | apenas em variáveis de ambiente do servidor; `.env` fora do git |

## LGPD

- **Ciência da política de privacidade** registrada com data/hora (banner no primeiro acesso).
- **Anonimização** do titular pelo administrador (nome, e-mail, CPF e matrícula removidos; sessões encerradas). Certificados emitidos são preservados por obrigação legal de guarda — decisão documentada e informada na interface.
- **Minimização** na validação pública.
- **Retenção**: definir na política da empresa (ex.: registros de treinamento pelo prazo exigido por fiscalização/clientes). Implementar rotina de expurgo conforme a política aprovada.
- **Incidentes**: usar a trilha de auditoria e os logs para investigação; plano de resposta e comunicação à ANPD/titulares deve ser formalizado pela Industec.

## Recomendações antes da produção

- Revisão jurídica da política de privacidade (`/privacidade` é um modelo-base).
- MFA para perfis administrativos e SSO corporativo (Fase 4).
- Limitador de taxa distribuído (Redis/Upstash) se houver mais de uma instância.
- Pentest externo antes da comercialização SaaS.
