# Modelo de dados

Fonte da verdade: `prisma/schema.prisma` + `prisma/migrations/`. Banco: PostgreSQL.

## Mapa das entidades pedidas → implementação

| Pedido | Implementado como | Observação |
|---|---|---|
| Organizations | `Organization` | `isDemo` marca dados demonstrativos |
| Users | `User` | identidade global (e-mail único) |
| Employees / Roles | `Member` (+ enum `Role`) | vínculo usuário↔empresa com perfil, matrícula, CPF criptografado, função, contrato, projeto, área, unidade |
| Permissions | `src/lib/rbac.ts` | matriz perfil→permissão em código, versionada e testada |
| Contracts / Projects / Departments / JobFunctions | `Contract`, `Project`, `Department`, `JobFunction`, `Unit` | `JobFunction` guarda CBO, GHE, riscos e atividades |
| Courses / CourseVersions | `Course`, `CourseVersion` | conteúdo e critérios ficam na versão |
| Modules / Lessons | `Module`, `Lesson` | `Lesson.type` = VIDEO / PDF / TEXT |
| Videos / Documents | `Asset` | arquivo privado com SHA-256; legendas também são `Asset` |
| Enrollments / Progress | `Enrollment`, `LessonProgress` | tempo efetivo, posição de retomada e máximo assistido |
| Assessments / Questions / Answers | `CourseVersion` (parâmetros), `Question`, `Option`, `AttemptAnswer` | |
| AssessmentAttempts | `AssessmentAttempt` | `layout` congela a prova sorteada |
| — (prática) | `PracticalRecord` | instrutor, data, local, APTO/INAPTO |
| Certificates | `Certificate`, `CertificateEvent` | snapshot imutável + histórico |
| Signatures | `Signature` | aceite com evidências; pronto para provedor externo |
| TrainingMatrix / Requirements | `TrainingRequirement` | função × curso × (contrato opcional), periodicidade, fundamento, validador |
| Notifications | `Notification` | `dedupeKey` evita alertas repetidos |
| AuditLogs | `AuditLog` | somente inserção (trigger) |
| — (sessões) | `Session`, `PasswordResetToken` | tokens guardados apenas como hash |

## Relacionamentos principais

```
Organization 1─N Member N─1 User
Organization 1─N Contract 1─N Project
Organization 1─N Course 1─N CourseVersion 1─N Module 1─N Lesson N─1 Asset
CourseVersion 1─N Question 1─N Option
Member 1─N Enrollment N─1 CourseVersion
Enrollment 1─N LessonProgress | AssessmentAttempt (1─N AttemptAnswer) | PracticalRecord | Certificate
Certificate 1─N CertificateEvent | Signature ; Certificate 1─1 Certificate (substituição)
JobFunction 1─N TrainingRequirement N─1 Course ; TrainingRequirement N─1 Contract (opcional)
```

## Regras de integridade

- **Unicidades**: e-mail; (empresa, código do curso); (curso, versão); (usuário, empresa); (matrícula, aula); (matrícula, nº da tentativa); (tentativa, questão); código do certificado; (função, curso, contrato).
- **CHECKs**: nota mínima 0–100; tentativas 1–20; carga horária, validade e periodicidade > 0 quando informadas.
- **Triggers** (`migrations/*_integrity_triggers`):
  - `AuditLog`: UPDATE/DELETE bloqueados.
  - `Certificate`: DELETE bloqueado; campos do snapshot (código, nome, curso, carga, datas, hash, arquivo) imutáveis; certificado cancelado/substituído não volta a válido.
- **Restrições de exclusão**: `CourseVersion` com matrículas não pode ser excluída (`Restrict`); certificados não são apagados em cascata.
- **Índices**: por organização+status, organização+perfil, contrato, validade de certificados, notificações não lidas, auditoria por data.

## Isolamento multiempresa

Todas as consultas passam por `organizationId` da sessão (`requireOrg`) e por `memberScope()` para dados de pessoas. Os testes E2E verificam que um usuário de outra empresa recebe 404 ao tentar acessar certificados, vídeos e matrículas da empresa demo.

Endurecimento opcional (Supabase/Postgres): habilitar **Row Level Security** com `SET app.org_id` por requisição como segunda barreira.
