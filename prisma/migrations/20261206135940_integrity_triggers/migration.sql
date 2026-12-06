-- Integridade: trilha de auditoria somente-inserção
CREATE OR REPLACE FUNCTION audit_log_immutable() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'AuditLog é somente inserção (operação % bloqueada)', TG_OP;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_log_no_update BEFORE UPDATE OR DELETE ON "AuditLog"
FOR EACH ROW EXECUTE FUNCTION audit_log_immutable();

-- Integridade: certificado emitido não pode ter o conteúdo alterado silenciosamente.
-- Apenas status/statusReason podem mudar (cancelamento/substituição), sempre com evento registrado pela aplicação.
CREATE OR REPLACE FUNCTION certificate_snapshot_immutable() RETURNS trigger AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    RAISE EXCEPTION 'Certificados não podem ser excluídos; use cancelamento';
  END IF;
  IF NEW."code" IS DISTINCT FROM OLD."code"
     OR NEW."holderName" IS DISTINCT FROM OLD."holderName"
     OR NEW."courseTitle" IS DISTINCT FROM OLD."courseTitle"
     OR NEW."courseCode" IS DISTINCT FROM OLD."courseCode"
     OR NEW."workloadHours" IS DISTINCT FROM OLD."workloadHours"
     OR NEW."completedAt" IS DISTINCT FROM OLD."completedAt"
     OR NEW."issuedAt" IS DISTINCT FROM OLD."issuedAt"
     OR NEW."validUntil" IS DISTINCT FROM OLD."validUntil"
     OR NEW."pdfSha256" IS DISTINCT FROM OLD."pdfSha256"
     OR NEW."pdfStorageKey" IS DISTINCT FROM OLD."pdfStorageKey"
     OR NEW."enrollmentId" IS DISTINCT FROM OLD."enrollmentId"
     OR NEW."organizationId" IS DISTINCT FROM OLD."organizationId" THEN
    RAISE EXCEPTION 'Conteúdo de certificado emitido é imutável; emita segunda via/substituição';
  END IF;
  IF OLD."status" <> 'VALID' AND NEW."status" IS DISTINCT FROM OLD."status" THEN
    RAISE EXCEPTION 'Certificado cancelado/substituído não pode ser reativado';
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER certificate_immutable BEFORE UPDATE OR DELETE ON "Certificate"
FOR EACH ROW EXECUTE FUNCTION certificate_snapshot_immutable();

-- Regras de domínio
ALTER TABLE "CourseVersion" ADD CONSTRAINT course_version_passing_score CHECK ("passingScore" BETWEEN 0 AND 100);
ALTER TABLE "CourseVersion" ADD CONSTRAINT course_version_max_attempts CHECK ("maxAttempts" BETWEEN 1 AND 20);
ALTER TABLE "CourseVersion" ADD CONSTRAINT course_version_workload CHECK ("workloadHours" IS NULL OR "workloadHours" > 0);
ALTER TABLE "CourseVersion" ADD CONSTRAINT course_version_validity CHECK ("validityMonths" IS NULL OR "validityMonths" > 0);
ALTER TABLE "TrainingRequirement" ADD CONSTRAINT requirement_periodicity CHECK ("periodicityMonths" IS NULL OR "periodicityMonths" > 0);
