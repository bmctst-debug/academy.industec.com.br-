# Situação dos critérios de aceitação

Verificado em ambiente de desenvolvimento (PostgreSQL 16, build de produção `next start`, Chromium).
Legenda: ✅ implementado e testado · 🟡 implementado, com ressalva · ⏳ depende de ação externa

| # | Critério | Situação | Evidência / ressalva |
|---|---|---|---|
| 1 | Usuários cadastrados | ✅ | Admin cadastra (convite por e-mail + senha temporária). Autocadastro público não foi habilitado de propósito (ambiente corporativo). |
| 2 | Login e autenticação | ✅ | E2E: login válido/ inválido; bloqueio por tentativas; recuperação de senha |
| 3 | Perfis e permissões | ✅ | 6 perfis; testes unitários de RBAC; E2E de acesso negado |
| 4 | Cadastro de cursos | ✅ | CMS com ficha técnica, versões, duplicar, publicar, despublicar, arquivar |
| 5 | Vídeos e documentos | ✅ | Upload streaming, Range, legendas; E2E reproduz vídeo real até concluir |
| 6 | Progresso no banco | ✅ | Heartbeat com anti-burla (unit + E2E) |
| 7 | Avaliações corrigidas | ✅ | Sorteio, tempo, tentativas, feedback (unit + E2E) |
| 8 | Aprovação/reprovação | ✅ | Nota mínima por curso; tentativas esgotadas → reprovado; liberação de tentativa extra |
| 9 | Certificados em PDF | ✅ | E2E baixa e verifica PDF |
| 10 | QR Code valida | ✅ | QR aponta para `/validar/<código>`; E2E valida sem sessão |
| 11 | Matriz de treinamentos | ✅ | Requisitos por função/contrato, periodicidade, status, atribuição automática de lacunas |
| 12 | Dashboard com dados reais | ✅ | Todas as métricas vêm de consultas ao banco, com filtros |
| 13 | Relatórios exportáveis | ✅ | 7 relatórios em Excel e PDF; E2E verifica download |
| 14 | Isolamento multiempresa testado | ✅ | E2E: outra empresa recebe 404 em certificado, vídeo e matrícula |
| 15 | Segurança e LGPD | ✅ | Ver SEGURANCA-LGPD.md. 🟡 política de privacidade é modelo-base para revisão jurídica |
| 16 | Dispositivos móveis | ✅ | Layout responsivo, menu gaveta, alvos de toque ≥ 44 px (capturas em iPhone 13) |
| 17 | Deploy documentado | ✅ | DEPLOY.md (Vercel+Supabase e Docker). 🟡 a imagem Docker não pôde ser construída aqui (sem daemon Docker no ambiente) — validar no CI/servidor |
| 18 | Processo de backup | ✅ | `backup.sh`/`restore.sh` testados (dump + restauração em banco separado) |
| 19 | Testes automatizados | ✅ | 31 unitários + 6 E2E; workflow de CI incluso |
| 20 | Sem funcionalidades simuladas | ✅ | Itens não implementados não aparecem na interface |

## Ressalvas honestas

- **Supabase Storage**: driver (gravação, leitura, upload direto por URL assinada e links temporários de reprodução) escrito conforme a API pública do Supabase, mas **não exercitado contra um projeto real** neste ambiente. O driver `local` foi testado ponta a ponta. Validar no primeiro deploy: enviar um vídeo e um PDF, assistir e emitir um certificado.
- **Notificações**: in-app funcionando (atribuição, conclusão, reprovação, certificado, vencimento, atualização de curso). Envio por **e-mail/WhatsApp das notificações** ainda não está ligado (e-mail já funciona para senha/convite).
- **Assinatura**: aceite eletrônico simples interno. Integração com Clicksign/ZapSign/DocuSign/ICP-Brasil: interface pronta, implementação depende de contrato e credenciais.
- **Publicação**: não foi feita — requer domínio e contas (Vercel/Supabase ou servidor) da Industec.
- **Conteúdo**: o catálogo NR/SSMA é estrutura em rascunho. Conteúdo, cargas horárias, validades e periodicidades precisam ser elaborados e validados por profissional habilitado.
