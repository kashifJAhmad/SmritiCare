const assert = require("node:assert/strict");
const { prisma } = require("../dist/config/database.js");
const service = require("../dist/services/medicalAccess.service.js");
const controller = require("../dist/controllers/medicalAccess.controller.js");

function response() { return { statusCode: 200, body: null, status(value) { this.statusCode = value; return this; }, json(value) { this.body = value; return this; } }; }

async function main() {
  const saved = {
    userFindUnique: prisma.user.findUnique,
    connectionFindUnique: prisma.caregiverPatient.findUnique,
    grantFindUnique: prisma.medicalAccessGrant.findUnique,
  };
  let role = "CAREGIVER";
  let connected = true;
  let grant = { canViewDocuments: true, canUploadDocuments: false, canDownloadDocuments: true, canManageAppointments: false, canDeleteDocuments: false, revokedAt: null, grantedAt: new Date("2026-12-01T00:00:00.000Z") };
  try {
    prisma.user.findUnique = async () => ({ id: "caregiver-1", role });
    prisma.caregiverPatient.findUnique = async () => connected ? { id: "connection-1" } : null;
    prisma.medicalAccessGrant.findUnique = async () => grant;

    let res = response();
    await controller.caregiverAccess({ userId: "caregiver-1", params: { patientId: "patient-1" } }, res);
    assert.equal(res.statusCode, 200);
    assert.deepEqual(res.body.permissions, { canViewDocuments: true, canUploadDocuments: false, canDownloadDocuments: true, canManageAppointments: false, canDeleteDocuments: false });
    assert.equal(res.body.active, true);
    console.log("PASS connected caregiver receives only their active grant permissions");

    grant = { ...grant, revokedAt: new Date() };
    res = response();
    await controller.caregiverAccess({ userId: "caregiver-1", params: { patientId: "patient-1" } }, res);
    assert.equal(res.body.active, false);
    assert(Object.values(res.body.permissions).every(value => value === false));
    console.log("PASS revoked grant returns all permissions denied");

    connected = false;
    res = response();
    await controller.caregiverAccess({ userId: "caregiver-1", params: { patientId: "patient-1" } }, res);
    assert.equal(res.statusCode, 403);
    console.log("PASS disconnected caregiver cannot inspect another patient's permission state");

    connected = true; role = "PATIENT";
    res = response();
    await controller.caregiverAccess({ userId: "patient-1", params: { patientId: "patient-1" } }, res);
    assert.equal(res.statusCode, 403);
    console.log("PASS patient identity cannot use caregiver permission inspection route");
  } finally {
    prisma.user.findUnique = saved.userFindUnique;
    prisma.caregiverPatient.findUnique = saved.connectionFindUnique;
    prisma.medicalAccessGrant.findUnique = saved.grantFindUnique;
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
