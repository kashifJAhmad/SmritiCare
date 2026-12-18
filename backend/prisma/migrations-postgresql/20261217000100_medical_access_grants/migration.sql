-- Additive medical access grants. Existing caregiver connections receive no grant.
CREATE TABLE "MedicalAccessGrant" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "caregiverId" TEXT NOT NULL,
    "canViewDocuments" BOOLEAN NOT NULL DEFAULT false,
    "canUploadDocuments" BOOLEAN NOT NULL DEFAULT false,
    "canDownloadDocuments" BOOLEAN NOT NULL DEFAULT false,
    "canManageAppointments" BOOLEAN NOT NULL DEFAULT false,
    "canDeleteDocuments" BOOLEAN NOT NULL DEFAULT false,
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    CONSTRAINT "MedicalAccessGrant_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MedicalAccessGrant_patientId_caregiverId_key"
    ON "MedicalAccessGrant"("patientId", "caregiverId");
CREATE INDEX "MedicalAccessGrant_patientId_revokedAt_idx"
    ON "MedicalAccessGrant"("patientId", "revokedAt");
CREATE INDEX "MedicalAccessGrant_caregiverId_revokedAt_idx"
    ON "MedicalAccessGrant"("caregiverId", "revokedAt");

ALTER TABLE "MedicalAccessGrant"
    ADD CONSTRAINT "MedicalAccessGrant_patientId_fkey"
    FOREIGN KEY ("patientId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
ALTER TABLE "MedicalAccessGrant"
    ADD CONSTRAINT "MedicalAccessGrant_caregiverId_fkey"
    FOREIGN KEY ("caregiverId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
