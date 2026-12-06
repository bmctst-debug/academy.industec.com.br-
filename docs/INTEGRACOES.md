# Integrações (Fase 4) — o que está preparado e como conectar

## Assinatura eletrônica (Clicksign, ZapSign, DocuSign, ICP-Brasil)

Hoje: aceite eletrônico simples interno com evidências (não é ICP-Brasil).
Para conectar um provedor:
1. Implemente `SignatureProvider` (`src/lib/signature/provider.ts`) em `src/lib/signature/<provedor>.ts` usando a API do provedor (credenciais em variáveis de ambiente, ex.: `CLICKSIGN_API_TOKEN`).
2. Na emissão (`issueCertificate`), chame `createEnvelope` e grave `Signature.provider/externalId`.
3. Crie `src/app/api/webhooks/<provedor>/route.ts` validando `verifyWebhook`, e ao concluir baixe o PDF assinado (`downloadSigned`), grave como novo arquivo e registre `CertificateEvent` "SIGNED".
4. Só exiba "assinatura digital ICP-Brasil" quando o provedor emitir com certificado ICP-Brasil.

## E-mail

`src/lib/email.ts` — `EMAIL_DRIVER=resend` + `RESEND_API_KEY` + `EMAIL_FROM`. Já usado em recuperação de senha e convites. Para notificações por e-mail, chame `sendMail` dentro de `notify()` (`src/lib/notify.ts`) conforme preferências do usuário.

## WhatsApp / push

Ponto único: `notify()`. Conectar WhatsApp Business Cloud API (Meta) ou Z-API, com opt-in registrado (LGPD). Push: Web Push (VAPID) com service worker.

## SCORM / xAPI

Adicionar `LessonType` SCORM: upload do pacote zip, extração para o storage, player em iframe com a API `window.API`/`API_1484_11` gravando `cmi.completion_status`/`score` em `LessonProgress`. xAPI: endpoint LRS (`/api/xapi/statements`) ou LRS externo (ex.: SCORM Cloud, Learning Locker).

## Inteligência artificial

Diretrizes: usar somente materiais aprovados do curso (RAG sobre `Lesson.body` e PDFs indexados), citar a fonte, não inventar exigências legais e não substituir instrutor/avaliação prática. Casos: tutor por curso, resumo de aulas, sugestão de trilhas a partir das lacunas da matriz (`computeMatrix`), apoio à criação de questões (sempre revisadas pelo instrutor).
