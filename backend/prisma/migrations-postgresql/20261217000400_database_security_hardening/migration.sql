-- Keep all application tables in the exposed public schema behind RLS.
-- The Express API uses the database owner role, as it does for the initial
-- schema; no client-facing policies are added. With RLS enabled and no policy,
-- Supabase Data API roles remain denied by default.
-- Also declare the uploader index in the Prisma schema's migration history.

-- The live catalog showed no application Data API usage and no row policies.
-- Remove inherited object-level privileges (including TRUNCATE/TRIGGER) from
-- client roles on public tables, and prevent those grants on future tables
-- created by the Prisma migration owner. The backend owner retains access.
BEGIN;

REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public
    REVOKE ALL PRIVILEGES ON TABLES FROM anon, authenticated, service_role;

-- Patient-owned memories, tasks, caregiver observations/assessments, and
-- cognitive/game results are retained history. Tighten their delete actions
-- without updating or deleting any existing rows. Existing validated foreign
-- keys establish that these replacements do not require a data backfill.
ALTER TABLE "Memory" DROP CONSTRAINT "Memory_userId_fkey";
ALTER TABLE "Memory"
    ADD CONSTRAINT "Memory_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Memory" DROP CONSTRAINT "Memory_createdById_fkey";
ALTER TABLE "Memory"
    ADD CONSTRAINT "Memory_createdById_fkey"
    FOREIGN KEY ("createdById") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Memory" DROP CONSTRAINT "Memory_updatedById_fkey";
ALTER TABLE "Memory"
    ADD CONSTRAINT "Memory_updatedById_fkey"
    FOREIGN KEY ("updatedById") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "Task" DROP CONSTRAINT "Task_userId_fkey";
ALTER TABLE "Task"
    ADD CONSTRAINT "Task_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CaregiverObservation" DROP CONSTRAINT "CaregiverObservation_patientId_fkey";
ALTER TABLE "CaregiverObservation"
    ADD CONSTRAINT "CaregiverObservation_patientId_fkey"
    FOREIGN KEY ("patientId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CaregiverObservation" DROP CONSTRAINT "CaregiverObservation_caregiverId_fkey";
ALTER TABLE "CaregiverObservation"
    ADD CONSTRAINT "CaregiverObservation_caregiverId_fkey"
    FOREIGN KEY ("caregiverId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CaregiverAssessment" DROP CONSTRAINT "CaregiverAssessment_patientId_fkey";
ALTER TABLE "CaregiverAssessment"
    ADD CONSTRAINT "CaregiverAssessment_patientId_fkey"
    FOREIGN KEY ("patientId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CaregiverAssessment" DROP CONSTRAINT "CaregiverAssessment_caregiverId_fkey";
ALTER TABLE "CaregiverAssessment"
    ADD CONSTRAINT "CaregiverAssessment_caregiverId_fkey"
    FOREIGN KEY ("caregiverId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GameResult" DROP CONSTRAINT "GameResult_gameId_fkey";
ALTER TABLE "GameResult"
    ADD CONSTRAINT "GameResult_gameId_fkey"
    FOREIGN KEY ("gameId") REFERENCES "Game"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "GameResult" DROP CONSTRAINT "GameResult_userId_fkey";
ALTER TABLE "GameResult"
    ADD CONSTRAINT "GameResult_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CognitiveScore" DROP CONSTRAINT "CognitiveScore_userId_fkey";
ALTER TABLE "CognitiveScore"
    ADD CONSTRAINT "CognitiveScore_userId_fkey"
    FOREIGN KEY ("userId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "CaregiverConnectionRequest" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CaregiverObservation" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CaregiverObservationAuditEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CaregiverAssessment" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "CognitiveAuditEntry" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "PatientLocationHistory" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MedicalDocument" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "MedicalAccessGrant" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "DoctorAppointment" ENABLE ROW LEVEL SECURITY;
-- The migration ledger contains operational metadata, not client data. Keep it
-- inaccessible to Supabase Data API roles; the Prisma owner bypasses RLS.
ALTER TABLE public."_prisma_migrations" ENABLE ROW LEVEL SECURITY;

-- SmritiCare authorization is implemented by the Express JWT API, not by
-- Supabase Auth claims. Explicit deny policies prevent a later table grant
-- from accidentally exposing rows through the Supabase Data API. The trusted
-- Prisma owner is not subject to RLS because FORCE ROW LEVEL SECURITY is not set.
CREATE POLICY "backend_only_no_data_api" ON "User"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "CaregiverPatient"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "CaregiverInvite"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "EmergencyContact"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "Task"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "Memory"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "MemoryMediaDeletion"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "Game"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "GameResult"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "CognitiveScore"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "PatientLocation"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "Alert"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "CaregiverConnectionRequest"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "CaregiverObservation"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "CaregiverObservationAuditEntry"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "CaregiverAssessment"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "CognitiveAuditEntry"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "PatientLocationHistory"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "MedicalDocument"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "MedicalAccessGrant"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON "DoctorAppointment"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);
CREATE POLICY "backend_only_no_data_api" ON public."_prisma_migrations"
    FOR ALL TO anon, authenticated, service_role USING (false) WITH CHECK (false);

CREATE INDEX IF NOT EXISTS "MedicalDocument_uploaderId_idx"
    ON "MedicalDocument"("uploaderId");

-- These ordinary indexes duplicate the leftmost key of their unique indexes.
-- The unique indexes remain, so lookups and uniqueness checks are preserved.
DROP INDEX IF EXISTS "CaregiverInvite_code_idx";
DROP INDEX IF EXISTS "PatientLocation_patientId_idx";

-- Patient and game-generated score records are append-only. Stable client IDs
-- make retries idempotent; they must never allow a later payload to overwrite
-- the server's original score or remove the audit record.
CREATE OR REPLACE FUNCTION prevent_patient_score_mutation() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Patient score records are immutable'
        USING ERRCODE = '55000';
END;
$$;
REVOKE ALL ON FUNCTION prevent_patient_score_mutation() FROM PUBLIC, anon, authenticated, service_role;

CREATE TRIGGER "GameResult_immutable"
    BEFORE UPDATE OR DELETE ON "GameResult"
    FOR EACH ROW EXECUTE FUNCTION prevent_patient_score_mutation();

CREATE TRIGGER "CognitiveScore_immutable"
    BEFORE UPDATE OR DELETE ON "CognitiveScore"
    FOR EACH ROW EXECUTE FUNCTION prevent_patient_score_mutation();

COMMIT;
