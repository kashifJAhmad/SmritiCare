CREATE TYPE "ConnectionRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED', 'DISCONNECTED');
CREATE TYPE "ObservationStatus" AS ENUM ('ACTIVE', 'ARCHIVED');

ALTER TABLE "Memory"
  ADD COLUMN "createdById" TEXT,
  ADD COLUMN "updatedById" TEXT,
  ADD COLUMN "createdByRole" "UserRole",
  ADD COLUMN "deletedAt" TIMESTAMP(3);
CREATE INDEX "Memory_userId_deletedAt_createdAt_idx" ON "Memory"("userId", "deletedAt", "createdAt");
ALTER TABLE "Memory" ADD CONSTRAINT "Memory_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Memory" ADD CONSTRAINT "Memory_updatedById_fkey" FOREIGN KEY ("updatedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "CaregiverConnectionRequest" (
  "id" TEXT NOT NULL,
  "caregiverId" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "status" "ConnectionRequestStatus" NOT NULL DEFAULT 'PENDING',
  "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "acceptedAt" TIMESTAMP(3),
  "rejectedAt" TIMESTAMP(3),
  "cancelledAt" TIMESTAMP(3),
  "disconnectedAt" TIMESTAMP(3),
  "actionedById" TEXT,
  CONSTRAINT "CaregiverConnectionRequest_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CaregiverConnectionRequest_patientId_status_requestedAt_idx" ON "CaregiverConnectionRequest"("patientId", "status", "requestedAt");
CREATE INDEX "CaregiverConnectionRequest_caregiverId_status_requestedAt_idx" ON "CaregiverConnectionRequest"("caregiverId", "status", "requestedAt");
CREATE INDEX "CaregiverConnectionRequest_caregiverId_patientId_status_idx" ON "CaregiverConnectionRequest"("caregiverId", "patientId", "status");
CREATE UNIQUE INDEX "CaregiverConnectionRequest_one_pending_pair_key" ON "CaregiverConnectionRequest"("caregiverId", "patientId") WHERE "status" = 'PENDING';
ALTER TABLE "CaregiverConnectionRequest" ADD CONSTRAINT "CaregiverConnectionRequest_caregiverId_fkey" FOREIGN KEY ("caregiverId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CaregiverConnectionRequest" ADD CONSTRAINT "CaregiverConnectionRequest_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CaregiverConnectionRequest" ADD CONSTRAINT "CaregiverConnectionRequest_actionedById_fkey" FOREIGN KEY ("actionedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "CaregiverObservation" (
  "id" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "caregiverId" TEXT NOT NULL,
  "text" TEXT NOT NULL,
  "category" TEXT,
  "status" "ObservationStatus" NOT NULL DEFAULT 'ACTIVE',
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "CaregiverObservation_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CaregiverObservation_patientId_createdAt_idx" ON "CaregiverObservation"("patientId", "createdAt");
CREATE INDEX "CaregiverObservation_caregiverId_patientId_createdAt_idx" ON "CaregiverObservation"("caregiverId", "patientId", "createdAt");
ALTER TABLE "CaregiverObservation" ADD CONSTRAINT "CaregiverObservation_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CaregiverObservation" ADD CONSTRAINT "CaregiverObservation_caregiverId_fkey" FOREIGN KEY ("caregiverId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "CaregiverObservationAuditEntry" (
  "id" TEXT NOT NULL,
  "observationId" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "caregiverId" TEXT NOT NULL,
  "recordType" TEXT NOT NULL,
  "previousValue" JSONB,
  "newValue" JSONB NOT NULL,
  "reason" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CaregiverObservationAuditEntry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CaregiverObservationAuditEntry_observationId_createdAt_idx" ON "CaregiverObservationAuditEntry"("observationId", "createdAt");
CREATE INDEX "CaregiverObservationAuditEntry_caregiverId_patientId_createdAt_idx" ON "CaregiverObservationAuditEntry"("caregiverId", "patientId", "createdAt");
ALTER TABLE "CaregiverObservationAuditEntry" ADD CONSTRAINT "CaregiverObservationAuditEntry_observationId_fkey" FOREIGN KEY ("observationId") REFERENCES "CaregiverObservation"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CaregiverObservationAuditEntry" ADD CONSTRAINT "CaregiverObservationAuditEntry_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CaregiverObservationAuditEntry" ADD CONSTRAINT "CaregiverObservationAuditEntry_caregiverId_fkey" FOREIGN KEY ("caregiverId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
CREATE FUNCTION prevent_caregiver_observation_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Caregiver observation audit entries are append-only';
END;
$$;
CREATE TRIGGER "CaregiverObservationAuditEntry_immutable" BEFORE UPDATE OR DELETE ON "CaregiverObservationAuditEntry" FOR EACH ROW EXECUTE FUNCTION prevent_caregiver_observation_audit_mutation();

CREATE TABLE "CaregiverAssessment" (
  "id" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "caregiverId" TEXT NOT NULL,
  "score" INTEGER,
  "category" TEXT NOT NULL,
  "notes" TEXT,
  "reason" TEXT NOT NULL,
  "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,
  "deletedAt" TIMESTAMP(3),
  CONSTRAINT "CaregiverAssessment_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CaregiverAssessment_patientId_recordedAt_idx" ON "CaregiverAssessment"("patientId", "recordedAt");
CREATE INDEX "CaregiverAssessment_caregiverId_patientId_recordedAt_idx" ON "CaregiverAssessment"("caregiverId", "patientId", "recordedAt");
ALTER TABLE "CaregiverAssessment" ADD CONSTRAINT "CaregiverAssessment_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "CaregiverAssessment" ADD CONSTRAINT "CaregiverAssessment_caregiverId_fkey" FOREIGN KEY ("caregiverId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "CognitiveAuditEntry" (
  "id" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "caregiverId" TEXT NOT NULL,
  "assessmentId" TEXT,
  "recordType" TEXT NOT NULL,
  "previousValue" JSONB,
  "newValue" JSONB NOT NULL,
  "reason" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CognitiveAuditEntry_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "CognitiveAuditEntry_patientId_createdAt_idx" ON "CognitiveAuditEntry"("patientId", "createdAt");
CREATE INDEX "CognitiveAuditEntry_assessmentId_idx" ON "CognitiveAuditEntry"("assessmentId");
ALTER TABLE "CognitiveAuditEntry" ADD CONSTRAINT "CognitiveAuditEntry_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CognitiveAuditEntry" ADD CONSTRAINT "CognitiveAuditEntry_caregiverId_fkey" FOREIGN KEY ("caregiverId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "CognitiveAuditEntry" ADD CONSTRAINT "CognitiveAuditEntry_assessmentId_fkey" FOREIGN KEY ("assessmentId") REFERENCES "CaregiverAssessment"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

CREATE FUNCTION prevent_cognitive_audit_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Cognitive audit entries are append-only';
END;
$$;
CREATE TRIGGER "CognitiveAuditEntry_immutable" BEFORE UPDATE OR DELETE ON "CognitiveAuditEntry" FOR EACH ROW EXECUTE FUNCTION prevent_cognitive_audit_mutation();

CREATE TABLE "PatientLocationHistory" (
  "id" TEXT NOT NULL,
  "patientId" TEXT NOT NULL,
  "latitude" DOUBLE PRECISION NOT NULL,
  "longitude" DOUBLE PRECISION NOT NULL,
  "accuracy" DOUBLE PRECISION,
  "source" TEXT,
  "sessionId" TEXT,
  "recordedAt" TIMESTAMP(3) NOT NULL,
  "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PatientLocationHistory_pkey" PRIMARY KEY ("id")
);
CREATE INDEX "PatientLocationHistory_patientId_recordedAt_idx" ON "PatientLocationHistory"("patientId", "recordedAt");
CREATE INDEX "PatientLocationHistory_patientId_sessionId_recordedAt_idx" ON "PatientLocationHistory"("patientId", "sessionId", "recordedAt");
ALTER TABLE "PatientLocationHistory" ADD CONSTRAINT "PatientLocationHistory_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
