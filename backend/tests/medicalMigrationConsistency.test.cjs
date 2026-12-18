const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const migrationRoot = path.join(process.cwd(), "prisma", "migrations-postgresql");
const migrationNames = fs.readdirSync(migrationRoot).filter((name) => fs.statSync(path.join(migrationRoot, name)).isDirectory()).sort();
const read = (name) => fs.readFileSync(path.join(migrationRoot, name, "migration.sql"), "utf8");
const baseName = "20261216000200_medical_documents";
const accessName = "20261217000100_medical_access_grants";
const appointmentName = "20261217000200_doctor_appointments";
const uploaderName = "20261217000300_medical_document_uploader";
const hardeningName = "20261217000400_database_security_hardening";
const base = read(baseName);
const access = read(accessName);
const appointments = read(appointmentName);
const uploader = read(uploaderName);
const hardening = read(hardeningName);
const schema = fs.readFileSync(path.join(process.cwd(), "prisma", "schema.prisma"), "utf8");
let assertions = 0;

assert.ok(migrationNames.indexOf(baseName) < migrationNames.indexOf(accessName)); assertions++;
assert.ok(migrationNames.indexOf(baseName) < migrationNames.indexOf(appointmentName)); assertions++;
assert.ok(migrationNames.indexOf(baseName) < migrationNames.indexOf(uploaderName)); assertions++;
assert.ok(migrationNames.indexOf(uploaderName) < migrationNames.indexOf(hardeningName)); assertions++;
for (const column of ["id", "patientId", "title", "documentType", "doctorName", "hospitalName", "documentDate", "storageKey", "mimeType", "fileSize", "notes", "createdAt", "updatedAt", "deletedAt"]) {
  assert.match(base, new RegExp(`"${column}"`)); assertions++;
}
assert.match(base, /CREATE TABLE "MedicalDocument"/); assertions++;
assert.match(base, /"storageKey" VARCHAR\(512\) NOT NULL/); assertions++;
assert.match(base, /"patientId"\) REFERENCES "User"\("id"\)\s+ON DELETE RESTRICT ON UPDATE CASCADE/); assertions++;
assert.match(base, /MedicalDocument_patientId_deletedAt_createdAt_idx/); assertions++;
assert.match(base, /MedicalDocument_patientId_documentType_documentDate_idx/); assertions++;
assert.match(uploader, /ADD COLUMN "uploaderId" TEXT/); assertions++;
assert.match(uploader, /SET "uploaderId" = "patientId" WHERE "uploaderId" IS NULL/); assertions++;
assert.match(uploader, /ALTER COLUMN "uploaderId" SET NOT NULL/); assertions++;
assert.match(uploader, /MedicalDocument_uploaderId_fkey/); assertions++;
assert.match(schema, /@@index\(\[uploaderId\]\)/); assertions++;
assert.match(access, /CREATE TABLE "MedicalAccessGrant"/); assertions++;
assert.match(appointments, /CREATE TABLE "DoctorAppointment"/); assertions++;
assert.doesNotMatch(base, /\b(?:DROP|TRUNCATE|DELETE FROM)\b/i); assertions++;
for (const table of ["CaregiverConnectionRequest", "CaregiverObservation", "CaregiverObservationAuditEntry", "CaregiverAssessment", "CognitiveAuditEntry", "PatientLocationHistory", "MedicalDocument", "MedicalAccessGrant", "DoctorAppointment", "_prisma_migrations"]) {
  assert.match(hardening, new RegExp(`ALTER TABLE (?:public\\.)?"${table}" ENABLE ROW LEVEL SECURITY`)); assertions++;
}
assert.equal((hardening.match(/CREATE POLICY "backend_only_no_data_api"/g) || []).length, 22); assertions++;
assert.match(hardening, /CREATE INDEX IF NOT EXISTS "MedicalDocument_uploaderId_idx"/); assertions++;
assert.match(hardening, /DROP INDEX IF EXISTS "CaregiverInvite_code_idx"/); assertions++;
assert.match(hardening, /DROP INDEX IF EXISTS "PatientLocation_patientId_idx"/); assertions++;
assert.doesNotMatch(schema, /@@index\(\[code\]\)/); assertions++;
assert.doesNotMatch(schema, /model PatientLocation \{[^}]*@@index\(\[patientId\]\)/s); assertions++;
assert.match(hardening, /CREATE TRIGGER "GameResult_immutable"\s+BEFORE UPDATE OR DELETE ON "GameResult"/); assertions++;
assert.match(hardening, /CREATE TRIGGER "CognitiveScore_immutable"\s+BEFORE UPDATE OR DELETE ON "CognitiveScore"/); assertions++;
assert.match(hardening, /DROP CONSTRAINT "GameResult_gameId_fkey"[\s\S]*ON DELETE RESTRICT/); assertions++;
assert.match(hardening, /DROP CONSTRAINT "GameResult_userId_fkey"[\s\S]*ON DELETE RESTRICT/); assertions++;
assert.match(hardening, /DROP CONSTRAINT "CognitiveScore_userId_fkey"[\s\S]*ON DELETE RESTRICT/); assertions++;
for (const [table, constraint] of [
  ["Memory", "Memory_userId_fkey"],
  ["Memory", "Memory_createdById_fkey"],
  ["Memory", "Memory_updatedById_fkey"],
  ["Task", "Task_userId_fkey"],
  ["CaregiverObservation", "CaregiverObservation_patientId_fkey"],
  ["CaregiverObservation", "CaregiverObservation_caregiverId_fkey"],
  ["CaregiverAssessment", "CaregiverAssessment_patientId_fkey"],
  ["CaregiverAssessment", "CaregiverAssessment_caregiverId_fkey"],
]) {
  assert.match(hardening, new RegExp(`DROP CONSTRAINT "${constraint}"[\\s\\S]*ADD CONSTRAINT "${constraint}"[\\s\\S]*ON DELETE RESTRICT`)); assertions++;
  assert.match(schema, new RegExp(`model ${table} \\{[\\s\\S]*?@relation[^\\n]*onDelete: Restrict`)); assertions++;
}
assert.match(hardening, /REVOKE ALL PRIVILEGES ON ALL TABLES IN SCHEMA public FROM anon, authenticated, service_role/); assertions++;
assert.match(hardening, /ALTER DEFAULT PRIVILEGES FOR ROLE postgres IN SCHEMA public[\s\S]*REVOKE ALL PRIVILEGES ON TABLES FROM anon, authenticated, service_role/); assertions++;
const executableHardening = hardening.replace(/^\s*--.*$/gm, "");
const expectedDenyPoliciesRemoved = executableHardening.replace(/CREATE POLICY "backend_only_no_data_api" ON [\w.\"]+\s+FOR ALL TO anon, authenticated, service_role USING \(false\) WITH CHECK \(false\);/g, "");
assert.doesNotMatch(expectedDenyPoliciesRemoved, /\bDROP\s+(?:TABLE|COLUMN|SCHEMA|DATABASE|TYPE)\b|\bTRUNCATE\b|\bDELETE\s+FROM\b|\bCREATE\s+POLICY\b/i); assertions++;
assert.equal((executableHardening.match(/USING \(false\) WITH CHECK \(false\)/g) || []).length, 22); assertions++;
assert.match(fs.readFileSync(path.join(process.cwd(), "..", ".gitattributes"), "utf8"), /migrations-postgresql\/\*\*\/migration\.sql text eol=lf/); assertions++;

console.log(`PASS medical PostgreSQL migration consistency (${assertions} assertions; static SQL review only)`);
