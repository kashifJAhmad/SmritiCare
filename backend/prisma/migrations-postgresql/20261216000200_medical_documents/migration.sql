-- Additive table foundation for patient-owned medical document metadata.
-- Keep object bytes in private S3; this table stores only the stable object key.
BEGIN;

CREATE TABLE "MedicalDocument" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "doctorName" TEXT,
    "hospitalName" TEXT,
    "documentDate" TIMESTAMP(3),
    "storageKey" VARCHAR(512) NOT NULL,
    "mimeType" TEXT NOT NULL,
    "fileSize" INTEGER NOT NULL,
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "deletedAt" TIMESTAMP(3),
    CONSTRAINT "MedicalDocument_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "MedicalDocument_patientId_deletedAt_createdAt_idx"
    ON "MedicalDocument"("patientId", "deletedAt", "createdAt");
CREATE INDEX "MedicalDocument_patientId_documentType_documentDate_idx"
    ON "MedicalDocument"("patientId", "documentType", "documentDate");

-- Restrict user deletion while medical records reference the account.
ALTER TABLE "MedicalDocument"
    ADD CONSTRAINT "MedicalDocument_patientId_fkey"
    FOREIGN KEY ("patientId") REFERENCES "User"("id")
    ON DELETE RESTRICT ON UPDATE CASCADE;

COMMIT;
