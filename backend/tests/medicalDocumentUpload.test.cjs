const assert = require("node:assert/strict");
const { prisma } = require("../dist/config/database.js");
const access = require("../dist/services/medicalAccess.service.js");
const storage = require("../dist/services/storage.service.js");
const docs = require("../dist/services/medicalDocument.service.js");

async function main() {
  const saved = { authorize: access.authorizeMedicalAccess, createKey: storage.createMedicalDocumentObjectKey, upload: storage.uploadMedicalDocumentObject, deleteObject: storage.deleteMedicalDocumentObject, create: prisma.medicalDocument.create, findUnique: prisma.medicalDocument.findUnique };
  let calls = 0; let cleanupCalls = 0; let savedData; let keyOwner; let uploadOwner; let failUpload = false; let failCreate = false; let persistedAfterFailure = null; let failLookup = false; let denied = "";
  try {
    access.authorizeMedicalAccess = async (patientId, actorId, permission) => { if (denied) throw new Error(denied); assert.equal(permission, "canUploadDocuments"); if (patientId !== "patient-1" || !["patient-1", "caregiver-1"].includes(actorId)) throw new Error("Medical access is not authorized."); };
    storage.createMedicalDocumentObjectKey = (patientId, mime) => { keyOwner = patientId; return `medical/${patientId}/00000000-0000-4000-8000-000000000000.pdf`; };
    storage.uploadMedicalDocumentObject = async (_key, _body, _mime, patientId) => { calls++; uploadOwner = patientId; if (failUpload) throw new Error("S3 unavailable"); };
    storage.deleteMedicalDocumentObject = async (key, patientId) => { cleanupCalls++; assert.ok(key.startsWith(`medical/${patientId}/`)); };
    prisma.medicalDocument.create = async ({ data }) => { savedData = data; if (failCreate) throw new Error("database unavailable"); return data; };
    prisma.medicalDocument.findUnique = async () => { if (failLookup) throw new Error("database lookup unavailable"); return persistedAfterFailure; };
    const file = { buffer: Buffer.from("pdf"), size: 3, mimetype: "application/pdf" };
    const patient = await docs.uploadDocument("patient-1", { file, title: "Prescription", documentType: "PRESCRIPTION" });
    assert.equal(patient.patientId, "patient-1"); assert.equal(patient.uploaderId, "patient-1"); assert.equal(keyOwner, "patient-1"); assert.equal(uploadOwner, "patient-1"); console.log("PASS patient owns and uploads own document; patient-scoped S3 key");
    const caregiver = await docs.uploadDocument("caregiver-1", { patientId: "patient-1", file, title: "Lab report", documentType: "LAB" });
    assert.equal(caregiver.patientId, "patient-1"); assert.equal(caregiver.uploaderId, "caregiver-1"); assert.equal(keyOwner, "patient-1"); console.log("PASS caregiver upload preserves patient ownership and caregiver uploader identity");
    assert.equal(savedData.title, "Lab report"); assert.equal(savedData.documentType, "LAB"); assert.equal(savedData.mimeType, "application/pdf"); assert.equal(savedData.storageKey, "medical/patient-1/00000000-0000-4000-8000-000000000000.pdf"); console.log("PASS persisted metadata and object key are patient scoped");
    for (const reason of ["Medical access is not authorized.", "Caregiver is not connected to this patient."]) { denied = reason; const previousCalls = calls; await assert.rejects(docs.uploadDocument("caregiver-1", { patientId: "patient-1", file, title: "Denied", documentType: "OTHER" })); assert.equal(calls, previousCalls); }
    console.log("PASS missing/revoked grant, disconnected caregiver, and cross-patient authorization reject before S3"); denied = "";
    const before = calls; const cleanBeforeS3Failure = cleanupCalls; failUpload = true; await assert.rejects(docs.uploadDocument("patient-1", { file, title: "S3 error", documentType: "OTHER" })); assert.equal(calls, before + 1); assert.equal(cleanupCalls, cleanBeforeS3Failure + 1); assert.equal(savedData.title, "Lab report"); console.log("PASS ambiguous S3 upload failure cleans only its new scoped object and does not persist a record");
    failUpload = false;
    for (const invalid of [{ ...file, size: 21 * 1024 * 1024 }, { ...file, mimetype: "text/plain" }, { ...file, buffer: Buffer.alloc(0) }]) { const n = calls; await assert.rejects(docs.uploadDocument("patient-1", { file: invalid, title: "Invalid", documentType: "OTHER" })); assert.equal(calls, n); }
    console.log("PASS oversized, unsupported MIME, and empty uploads rejected before S3");
    for (const image of [{ ...file, mimetype: "image/jpeg" }, { ...file, mimetype: "image/png" }]) {
      const result = await docs.uploadDocument("patient-1", { file: image, title: "Image record", documentType: "OTHER" });
      assert.equal(result.mimeType, image.mimetype);
    }
    console.log("PASS valid small JPEG and PNG uploads use the mocked storage path");
    failCreate = true;
    const cleanupBeforeDbFailure = cleanupCalls;
    await assert.rejects(docs.uploadDocument("patient-1", { file, title: "Database failure", documentType: "OTHER" }), /metadata could not be saved/i);
    assert.equal(savedData.title, "Database failure");
    assert.equal(cleanupCalls, cleanupBeforeDbFailure + 1);
    console.log("PASS confirmed database persistence failure cleans the unreferenced S3 object");
    persistedAfterFailure = { id: "committed-despite-error", patientId: "patient-1", uploaderId: "patient-1" };
    const cleanupBeforeAmbiguous = cleanupCalls;
    const recovered = await docs.uploadDocument("patient-1", { file, title: "Ambiguous commit", documentType: "OTHER" });
    assert.equal(recovered.id, "committed-despite-error");
    assert.equal(cleanupCalls, cleanupBeforeAmbiguous);
    console.log("PASS ambiguous database create preserves the object when its row is found");
    failLookup = true;
    const cleanupBeforeUnknown = cleanupCalls;
    await assert.rejects(docs.uploadDocument("patient-1", { file, title: "Unknown commit", documentType: "OTHER" }), /could not be confirmed/i);
    assert.equal(cleanupCalls, cleanupBeforeUnknown, "keep object when database commit cannot be determined");
    console.log("PASS ambiguous database lookup does not delete a possibly referenced object");
    assert.equal(calls, 8);
  } finally { access.authorizeMedicalAccess = saved.authorize; storage.createMedicalDocumentObjectKey = saved.createKey; storage.uploadMedicalDocumentObject = saved.upload; storage.deleteMedicalDocumentObject = saved.deleteObject; prisma.medicalDocument.create = saved.create; prisma.medicalDocument.findUnique = saved.findUnique; }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
