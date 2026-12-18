ALTER TABLE "MedicalDocument" ADD COLUMN "uploaderId" TEXT;
UPDATE "MedicalDocument" SET "uploaderId" = "patientId" WHERE "uploaderId" IS NULL;
ALTER TABLE "MedicalDocument" ALTER COLUMN "uploaderId" SET NOT NULL;
CREATE INDEX "MedicalDocument_uploaderId_idx" ON "MedicalDocument"("uploaderId");
ALTER TABLE "MedicalDocument" ADD CONSTRAINT "MedicalDocument_uploaderId_fkey" FOREIGN KEY ("uploaderId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
