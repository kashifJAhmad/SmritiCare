const assert = require("node:assert/strict");
const { prisma } = require("../dist/config/database.js");
const service = require("../dist/services/caregiverEcosystem.service.js");
const memory = require("../dist/services/memory.service.js");

async function main() {
  const saved = {
    userFindUnique: prisma.user.findUnique,
    connectionFindUnique: prisma.caregiverPatient.findUnique,
    requestFindFirst: prisma.caregiverConnectionRequest.findFirst,
    requestCreate: prisma.caregiverConnectionRequest.create,
    memoryCreate: prisma.memory.create,
    connectionCreate: prisma.caregiverPatient.create,
    transaction: prisma.$transaction,
    auditCreate: prisma.cognitiveAuditEntry.create,
    assessmentCreate: prisma.caregiverAssessment.create,
    requestFindUnique: prisma.caregiverConnectionRequest.findUnique,
    requestUpdate: prisma.caregiverConnectionRequest.update,
    requestUpdateMany: prisma.caregiverConnectionRequest.updateMany,
    connectionUpsert: prisma.caregiverPatient.upsert,
    observationFindFirst: prisma.caregiverObservation.findFirst,
    observationAuditFindMany: prisma.caregiverObservationAuditEntry.findMany,
  };
  let activeConnectionWrites = 0;
  try {
    prisma.user.findUnique = async ({ where }) => where.id === "caregiver"
      ? { role: "CAREGIVER" }
      : where.patientCode ? { id: "patient", role: "PATIENT" } : { role: "PATIENT", caregiverAccess: true };
    prisma.caregiverPatient.findUnique = async () => null;
    prisma.caregiverConnectionRequest.findFirst = async () => null;
    prisma.caregiverConnectionRequest.create = async ({ data }) => ({ ...data, status: "PENDING", id: "pending-id" });
    prisma.caregiverPatient.create = async () => { activeConnectionWrites++; throw new Error("request must not activate access"); };
    const pending = await service.createConnectionRequest("caregiver", "SC-PAT-ABC123");
    assert.equal(pending.status, "PENDING");
    assert.equal(activeConnectionWrites, 0);
    assert.equal(pending.patientId, "patient");
    assert.equal(pending.caregiverId, "caregiver");

    let activatedConnections = 0;
    let patientAccessEnabled = false;
    prisma.$transaction = async callback => callback({
      caregiverConnectionRequest: {
        findUnique: async () => ({ id: "pending-id", caregiverId: "caregiver", patientId: "patient", status: "PENDING" }),
        updateMany: async () => ({ count: 1 }),
      },
      user: { findUnique: async () => ({ role: "PATIENT", caregiverAccess: patientAccessEnabled }) },
      caregiverPatient: { upsert: async () => { activatedConnections++; return {}; } },
    });
    await assert.rejects(service.actionConnectionRequest("patient", "pending-id", "accept"), /Enable caregiver access/);
    assert.equal(activatedConnections, 0, "consent-disabled patients must not create an active link");
    patientAccessEnabled = true;
    const accepted = await service.actionConnectionRequest("patient", "pending-id", "accept");
    assert.equal(accepted.status, "ACCEPTED");
    assert.equal(activatedConnections, 1);

    let cancelUpdated = false;
    prisma.$transaction = async callback => callback({
      caregiverConnectionRequest: {
        findUnique: async () => ({ id: "pending-id", caregiverId: "caregiver", patientId: "patient", status: "PENDING" }),
        updateMany: async ({ where, data }) => { assert.equal(where.status, "PENDING"); assert.equal(data.status, "CANCELLED"); cancelUpdated = true; return { count: 1 }; },
      },
      user: { findUnique: async () => ({ role: "CAREGIVER" }) },
    });
    await assert.rejects(service.actionConnectionRequest("other-caregiver", "pending-id", "cancel"), /not authorized/);
    assert.equal(cancelUpdated, false, "another caregiver must not cancel this request");
    const cancelled = await service.actionConnectionRequest("caregiver", "pending-id", "cancel");
    assert.equal(cancelled.status, "CANCELLED");
    assert.equal(cancelUpdated, true);

    prisma.user.findUnique = async ({ where }) => where.id === "other-caregiver"
      ? { role: "CAREGIVER" }
      : where.id === "caregiver" ? { role: "CAREGIVER" } : { id: "patient", role: "PATIENT", caregiverAccess: true, gpsSharing: true };
    prisma.caregiverPatient.findUnique = async ({ where }) => where.caregiverId_patientId?.caregiverId === "other-caregiver" ? null : ({ id: "active-link" });
    const savedObservation = { id: "observation-1", caregiverId: "caregiver", patientId: "patient", text: "Before", category: "Memory", status: "ACTIVE", deletedAt: null };
    const observationAudit = [];
    prisma.$transaction = async callback => callback({
      caregiverObservation: {
        create: async ({ data }) => ({ ...savedObservation, ...data }),
        findFirst: async () => savedObservation,
        update: async ({ data }) => ({ ...savedObservation, ...data }),
      },
      caregiverObservationAuditEntry: {
        create: async ({ data }) => { observationAudit.push(data); return data; },
        findMany: async () => observationAudit,
      },
    });
    const newObservation = await service.createObservation("caregiver", "patient", { text: "Before", category: "Memory" });
    await service.updateObservation("caregiver", "patient", newObservation.id, { text: "After", reason: "Corrected wording" });
    await service.deleteObservation("caregiver", "patient", newObservation.id);
    assert.deepEqual(observationAudit.map(entry => entry.recordType), ["OBSERVATION_CREATED", "OBSERVATION_UPDATED", "OBSERVATION_DELETED"]);
    assert.equal(observationAudit[1].previousValue.text, "Before");
    assert.equal(observationAudit[1].newValue.text, "After");
    assert.equal(observationAudit[1].reason, "Corrected wording");
    await assert.rejects(service.listObservationAudit("other-caregiver", "patient", newObservation.id), /not connected/);

    prisma.caregiverPatient.findUnique = async () => null;
    prisma.memory.create = async () => { throw new Error("must not write without active relationship"); };
    await assert.rejects(memory.createMemoryForPatient("caregiver", "patient", { title: "Private", description: "Test" }), /not connected/);

    prisma.caregiverPatient.findUnique = async () => ({ id: "active-link" });
    let auditWrites = 0;
    let assessmentWrites = 0;
    let createdAssessmentId = "";
    prisma.$transaction = async callback => callback({
      caregiverAssessment: { create: async ({ data }) => { assessmentWrites++; createdAssessmentId = data.id; return { id: data.id, ...data }; } },
      cognitiveAuditEntry: { create: async ({ data }) => { auditWrites++; assert.equal(data.recordType, "ASSESSMENT_CREATED"); assert.equal(data.assessmentId, createdAssessmentId); return data; } },
    });
    const assessment = await service.createAssessment("caregiver", "patient", { category: "Memory", score: 70, reason: "Recorded after today's activity" });
    assert.equal(assessment.patientId, "patient");
    assert.equal(assessmentWrites, 1);
    assert.equal(auditWrites, 1, "assessment create and audit entry must run in the same transaction");

    console.log("PASS caregiver requests create pending records without an active connection");
    console.log("PASS accepting a caregiver request requires patient caregiver-access consent");
    console.log("PASS caregiver patient-memory writes require a live connected relationship");
    console.log("PASS caregiver assessment creation writes its audit record in the same transaction");
    console.log("PASS only the owning caregiver can cancel a pending request");
    console.log("PASS observation create/update/delete append prior and new values with private authorization");
  } finally {
    prisma.user.findUnique = saved.userFindUnique;
    prisma.caregiverPatient.findUnique = saved.connectionFindUnique;
    prisma.caregiverConnectionRequest.findFirst = saved.requestFindFirst;
    prisma.caregiverConnectionRequest.create = saved.requestCreate;
    prisma.memory.create = saved.memoryCreate;
    prisma.caregiverPatient.create = saved.connectionCreate;
    prisma.$transaction = saved.transaction;
    prisma.cognitiveAuditEntry.create = saved.auditCreate;
    prisma.caregiverAssessment.create = saved.assessmentCreate;
    prisma.caregiverConnectionRequest.findUnique = saved.requestFindUnique;
    prisma.caregiverConnectionRequest.update = saved.requestUpdate;
    prisma.caregiverConnectionRequest.updateMany = saved.requestUpdateMany;
    prisma.caregiverPatient.upsert = saved.connectionUpsert;
    prisma.caregiverObservation.findFirst = saved.observationFindFirst;
    prisma.caregiverObservationAuditEntry.findMany = saved.observationAuditFindMany;
  }
}
main().catch(error => { console.error(error); process.exitCode = 1; });
