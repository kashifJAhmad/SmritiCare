const assert = require("node:assert/strict");
const { prisma } = require("../dist/config/database.js");
const service = require("../dist/services/medicalAccess.service.js");
const controller = require("../dist/controllers/medicalAccess.controller.js");
const { authenticate } = require("../dist/middleware/auth.middleware.js");

const permissions = { canViewDocuments: true, canUploadDocuments: true, canDownloadDocuments: true, canManageAppointments: true, canDeleteDocuments: true };
function response() { return { statusCode: 200, body: null, status(n) { this.statusCode = n; return this; }, json(v) { this.body = v; return this; } }; }
async function main() {
  const original = { user: prisma.user, caregiverPatient: prisma.caregiverPatient, medicalAccessGrant: prisma.medicalAccessGrant };
  const saved = { userFindUnique: prisma.user.findUnique, connectionFindUnique: prisma.caregiverPatient.findUnique, connectionFindMany: prisma.caregiverPatient.findMany, grantFindMany: prisma.medicalAccessGrant.findMany, grantFindUnique: prisma.medicalAccessGrant.findUnique, grantUpsert: prisma.medicalAccessGrant.upsert, grantUpdate: prisma.medicalAccessGrant.update };
  let grant = null; let connected = true; let grantCalls = 0;
  try {
    prisma.user.findUnique = async ({ where }) => where.id === "caregiver" ? { id: "caregiver", role: "CAREGIVER" } : { id: where.id, role: "PATIENT" };
    prisma.caregiverPatient.findUnique = async () => connected ? { id: "connection" } : null;
    prisma.caregiverPatient.findMany = async () => [{ caregiverId: "caregiver", caregiver: { id: "caregiver", fullName: "Care Partner", email: "care@example.test" } }];
    prisma.medicalAccessGrant.findMany = async () => grant ? [grant] : [];
    prisma.medicalAccessGrant.findUnique = async () => grant;
    prisma.medicalAccessGrant.upsert = async ({ create, update }) => { grantCalls++; grant = { ...(grant || create), ...update, revokedAt: update.revokedAt }; return grant; };
    prisma.medicalAccessGrant.update = async ({ data }) => { grant = { ...grant, ...data }; return grant; };

    let res = response(); await controller.list({ userId: "patient", params: {}, query: {} }, res);
    assert.equal(res.body.caregivers[0].active, false); assert(Object.values(res.body.caregivers[0].permissions).every(v => v === false)); console.log("PASS list defaults permissions to false for connected caregiver without grant");
    res = response(); await controller.grant({ userId: "patient", params: { caregiverId: "caregiver" }, body: permissions }, res);
    assert.equal(res.statusCode, 201); assert.equal(grant.canDeleteDocuments, true); console.log("PASS patient grants all explicit permissions");
    res = response(); await controller.update({ userId: "patient", params: { caregiverId: "caregiver" }, body: { canViewDocuments: true } }, res);
    assert.equal(res.statusCode, 200); assert.equal(grant.canUploadDocuments, false); console.log("PASS update explicitly resets omitted permissions to false");
    res = response(); await controller.revoke({ userId: "patient", params: { caregiverId: "caregiver" }, body: {} }, res);
    assert.equal(res.statusCode, 200); assert(grant.revokedAt); await assert.rejects(service.authorizeMedicalAccess("patient", "caregiver", "canViewDocuments")); console.log("PASS revoke clears permissions and blocks subsequent authorization");
    res = response(); await controller.grant({ userId: "patient", params: { caregiverId: "caregiver" }, body: { canViewDocuments: true } }, res);
    assert.equal(res.statusCode, 201); assert.equal(grant.revokedAt, null); assert.equal(grantCalls, 3); console.log("PASS re-grant reactivates the same unique grant");
    connected = false; res = response(); await controller.grant({ userId: "patient", params: { caregiverId: "caregiver" }, body: permissions }, res); assert.equal(res.statusCode, 409); console.log("PASS disconnected caregiver cannot receive grant");
    res = response(); await controller.grant({ userId: "caregiver", params: { caregiverId: "caregiver" }, body: permissions }, res); assert.equal(res.statusCode, 403); console.log("PASS caregiver cannot manage patient consent or grant self access");
    res = response(); await controller.grant({ userId: "patient", params: { caregiverId: "caregiver" }, body: { ...permissions, patientId: "other" } }, res); assert.equal(res.statusCode, 400); console.log("PASS body-supplied patient identity rejected");
    await assert.rejects(service.authorizeMedicalAccess("other-patient", "caregiver", "canViewDocuments")); console.log("PASS cross-patient medical authorization rejected");
    prisma.user.findUnique = async () => ({ role: "PATIENT" }); assert.equal((await service.authorizeMedicalAccess("patient", "patient", "canViewDocuments")).caregiverId, null); console.log("PASS patient self-access does not require caregiver grant");
    res = response(); await controller.list({ params: {}, query: {} }, res); assert.equal(res.statusCode, 400); console.log("PASS missing authenticated identity rejected");
  } finally { Object.assign(prisma, original); Object.assign(prisma.user, { findUnique: saved.userFindUnique }); Object.assign(prisma.caregiverPatient, { findUnique: saved.connectionFindUnique, findMany: saved.connectionFindMany }); Object.assign(prisma.medicalAccessGrant, { findMany: saved.grantFindMany, findUnique: saved.grantFindUnique, upsert: saved.grantUpsert, update: saved.grantUpdate }); }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
