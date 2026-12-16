import { randomUUID } from "crypto";
import { UserRole } from "@prisma/client";
import { prisma } from "../config/database";
import { requireCaregiverPatientAccess, requirePatient } from "./caregiverAccess.service";

export async function createConnectionRequest(caregiverId: string, patientCode: unknown) {
  const actor = await prisma.user.findUnique({ where: { id: caregiverId }, select: { role: true } });
  if (actor?.role !== UserRole.CAREGIVER) throw new Error("Only caregivers can request a patient connection.");
  if (typeof patientCode !== "string" || !patientCode.trim()) throw new Error("Patient code is required.");
  const patient = await prisma.user.findUnique({ where: { patientCode: patientCode.trim().toUpperCase() }, select: { id: true, role: true } });
  if (!patient || patient.role !== UserRole.PATIENT) throw new Error("Patient code was not found.");
  if (patient.id === caregiverId) throw new Error("You cannot connect to yourself.");
  const linked = await prisma.caregiverPatient.findUnique({ where: { caregiverId_patientId: { caregiverId, patientId: patient.id } } });
  if (linked) throw new Error("This patient is already connected to you.");
  const pending = await prisma.caregiverConnectionRequest.findFirst({ where: { caregiverId, patientId: patient.id, status: "PENDING" } });
  if (pending) return pending;
  return prisma.caregiverConnectionRequest.create({ data: { caregiverId, patientId: patient.id } });
}

export async function listConnectionRequests(userId: string, direction: "incoming" | "outgoing") {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { role: true } });
  if (!user) throw new Error("User not found.");
  if ((direction === "incoming" && user.role !== UserRole.PATIENT) || (direction === "outgoing" && user.role !== UserRole.CAREGIVER)) throw new Error("This request list is not available for this account role.");
  return prisma.caregiverConnectionRequest.findMany({ where: direction === "incoming" ? { patientId: userId } : { caregiverId: userId }, include: { caregiver: { select: { id: true, fullName: true, profileImageUrl: true } }, patient: { select: { id: true, fullName: true } } }, orderBy: { requestedAt: "desc" }, take: 100 });
}

export async function actionConnectionRequest(userId: string, requestId: string, action: "accept" | "reject" | "cancel") {
  return prisma.$transaction(async tx => {
    const request = await tx.caregiverConnectionRequest.findUnique({ where: { id: requestId } });
    if (!request || request.status !== "PENDING") throw new Error("Pending connection request not found.");
    if (action === "cancel" ? request.caregiverId !== userId : request.patientId !== userId) throw new Error("You are not authorized to action this request.");
    const user = await tx.user.findUnique({ where: { id: userId }, select: { role: true } });
    if ((action === "cancel" && user?.role !== UserRole.CAREGIVER) || (action !== "cancel" && user?.role !== UserRole.PATIENT)) throw new Error("This action is not available for this account role.");
    if (action === "accept") {
      const patient = await tx.user.findUnique({ where: { id: userId }, select: { caregiverAccess: true } });
      if (!patient?.caregiverAccess) throw new Error("Enable caregiver access in your profile before accepting a request.");
    }
    const status: "ACCEPTED" | "REJECTED" | "CANCELLED" = action === "accept" ? "ACCEPTED" : action === "reject" ? "REJECTED" : "CANCELLED";
    const update = { status, actionedById: userId, ...(action === "accept" ? { acceptedAt: new Date() } : {}), ...(action === "reject" ? { rejectedAt: new Date() } : {}), ...(action === "cancel" ? { cancelledAt: new Date() } : {}) };
    const transition = await tx.caregiverConnectionRequest.updateMany({ where: { id: requestId, status: "PENDING" }, data: update });
    if (transition.count !== 1) throw new Error("This request has already been actioned.");
    const updated = { ...request, ...update };
    if (action === "accept") await tx.caregiverPatient.upsert({ where: { caregiverId_patientId: { caregiverId: request.caregiverId, patientId: request.patientId } }, create: { caregiverId: request.caregiverId, patientId: request.patientId }, update: {} });
    return updated;
  });
}

export async function disconnectPatientConnection(userId: string, connectionId: string) {
  return prisma.$transaction(async tx => {
    const connection = await tx.caregiverPatient.findUnique({ where: { id: connectionId } });
    if (!connection || (connection.caregiverId !== userId && connection.patientId !== userId)) throw new Error("Caregiver connection not found or not authorized.");
    await tx.caregiverPatient.delete({ where: { id: connectionId } });
    await tx.caregiverConnectionRequest.updateMany({ where: { caregiverId: connection.caregiverId, patientId: connection.patientId, status: "ACCEPTED" }, data: { status: "DISCONNECTED", disconnectedAt: new Date(), actionedById: userId } });
    return { id: connectionId, removed: true };
  });
}

export async function listObservations(caregiverId: string, patientId: string) {
  await requireCaregiverPatientAccess(caregiverId, patientId);
  return prisma.caregiverObservation.findMany({ where: { caregiverId, patientId, deletedAt: null }, orderBy: { createdAt: "desc" }, take: 100 });
}
export async function createObservation(caregiverId: string, patientId: string, input: { text: unknown; category?: unknown; reason?: unknown }) {
  await requireCaregiverPatientAccess(caregiverId, patientId);
  if (typeof input.text !== "string" || !input.text.trim() || input.text.length > 5000) throw new Error("Observation must contain 1 to 5000 characters.");
  const value = { text: input.text.trim(), category: typeof input.category === "string" ? input.category.trim().slice(0, 80) || null : null, status: "ACTIVE" as const };
  return prisma.$transaction(async tx => {
    const observation = await tx.caregiverObservation.create({ data: { caregiverId, patientId, ...value } });
    await tx.caregiverObservationAuditEntry.create({ data: { observationId: observation.id, caregiverId, patientId, recordType: "OBSERVATION_CREATED", newValue: value, reason: typeof input.reason === "string" ? input.reason.trim().slice(0, 2000) || null : null } });
    return observation;
  });
}
export async function updateObservation(caregiverId: string, patientId: string, id: string, input: { text?: unknown; category?: unknown; status?: unknown; reason?: unknown }) {
  await requireCaregiverPatientAccess(caregiverId, patientId);
  if (input.status !== undefined && input.status !== "ACTIVE" && input.status !== "ARCHIVED") throw new Error("Invalid observation status.");
  if (input.text !== undefined && (typeof input.text !== "string" || !(input.text as string).trim() || (input.text as string).length > 5000)) throw new Error("Observation must contain 1 to 5000 characters.");
  return prisma.$transaction(async tx => {
    const record = await tx.caregiverObservation.findFirst({ where: { id, patientId, caregiverId, deletedAt: null } });
    if (!record) throw new Error("Observation not found.");
    const data = { ...(input.text !== undefined ? { text: (input.text as string).trim() } : {}), ...(input.category !== undefined ? { category: typeof input.category === "string" ? input.category.trim().slice(0, 80) || null : null } : {}), ...(input.status !== undefined ? { status: input.status as "ACTIVE" | "ARCHIVED" } : {}) };
    const updated = await tx.caregiverObservation.update({ where: { id }, data });
    await tx.caregiverObservationAuditEntry.create({ data: { observationId: id, caregiverId, patientId, recordType: "OBSERVATION_UPDATED", previousValue: { text: record.text, category: record.category, status: record.status }, newValue: { text: updated.text, category: updated.category, status: updated.status }, reason: typeof input.reason === "string" ? input.reason.trim().slice(0, 2000) || null : null } });
    return updated;
  });
}
export async function deleteObservation(caregiverId: string, patientId: string, id: string) {
  await requireCaregiverPatientAccess(caregiverId, patientId);
  return prisma.$transaction(async tx => {
    const record = await tx.caregiverObservation.findFirst({ where: { id, patientId, caregiverId, deletedAt: null } });
    if (!record) throw new Error("Observation not found.");
    const deletedAt = new Date();
    await tx.caregiverObservation.update({ where: { id }, data: { deletedAt } });
    await tx.caregiverObservationAuditEntry.create({ data: { observationId: id, caregiverId, patientId, recordType: "OBSERVATION_DELETED", previousValue: { text: record.text, category: record.category, status: record.status }, newValue: { deletedAt: deletedAt.toISOString() }, reason: null } });
    return { id, deleted: true };
  });
}

export async function listObservationAudit(caregiverId: string, patientId: string, observationId: string) {
  await requireCaregiverPatientAccess(caregiverId, patientId);
  const observation = await prisma.caregiverObservation.findFirst({ where: { id: observationId, patientId, caregiverId }, select: { id: true } });
  if (!observation) throw new Error("Observation not found.");
  return prisma.caregiverObservationAuditEntry.findMany({ where: { observationId, patientId, caregiverId }, orderBy: { createdAt: "desc" }, take: 100 });
}

function validateAssessment(input: { score?: unknown; category?: unknown; reason?: unknown }) {
  if (input.score !== undefined && input.score !== null && (!Number.isInteger(input.score) || Number(input.score) < 0 || Number(input.score) > 100)) throw new Error("Assessment score must be from 0 to 100.");
  if (typeof input.category !== "string" || !input.category.trim() || input.category.length > 80) throw new Error("Assessment category is required.");
  if (typeof input.reason !== "string" || !input.reason.trim() || input.reason.length > 2000) throw new Error("A reason is required for the assessment.");
}
export async function listAssessments(actorId: string, patientId: string) {
  const actor = await prisma.user.findUnique({ where: { id: actorId }, select: { role: true } });
  if (actor?.role === UserRole.PATIENT) {
    if (actorId !== patientId) throw new Error("Not authorized.");
    return prisma.caregiverAssessment.findMany({ where: { patientId, deletedAt: null }, orderBy: { recordedAt: "desc" }, take: 100 });
  }
  await requireCaregiverPatientAccess(actorId, patientId);
  return prisma.caregiverAssessment.findMany({ where: { patientId, deletedAt: null }, orderBy: { recordedAt: "desc" }, take: 100 });
}
export async function createAssessment(caregiverId: string, patientId: string, input: { score?: unknown; category?: unknown; notes?: unknown; reason?: unknown }) {
  await requireCaregiverPatientAccess(caregiverId, patientId);
  validateAssessment(input);
  const assessmentId = randomUUID();
  return prisma.$transaction(async tx => {
    const value: { score: number | null; category: string; notes: string | null } = { score: input.score as number | null ?? null, category: (input.category as string).trim(), notes: typeof input.notes === "string" ? input.notes.trim() || null : null };
    const assessment = await tx.caregiverAssessment.create({ data: { id: assessmentId, caregiverId, patientId, ...value, reason: (input.reason as string).trim() } });
    await tx.cognitiveAuditEntry.create({ data: { caregiverId, patientId, assessmentId, recordType: "ASSESSMENT_CREATED", previousValue: undefined, newValue: value, reason: (input.reason as string).trim() } });
    return assessment;
  });
}
export async function updateAssessment(caregiverId: string, patientId: string, assessmentId: string, input: { score?: unknown; category?: unknown; notes?: unknown; reason?: unknown }) {
  await requireCaregiverPatientAccess(caregiverId, patientId);
  const current = await prisma.caregiverAssessment.findFirst({ where: { id: assessmentId, patientId, caregiverId, deletedAt: null } });
  if (!current) throw new Error("Assessment not found or not owned by this caregiver.");
  const value: { score: number | null; category: string; notes: string | null } = { score: input.score === undefined ? current.score : input.score as number | null, category: input.category === undefined ? current.category : input.category as string, notes: input.notes === undefined ? current.notes : input.notes as string | null };
  const reason = typeof input.reason === "string" ? input.reason.trim() : "";
  validateAssessment({ ...value, reason });
  return prisma.$transaction(async tx => {
    const updated = await tx.caregiverAssessment.update({ where: { id: assessmentId }, data: { ...value, reason } });
    await tx.cognitiveAuditEntry.create({ data: { caregiverId, patientId, assessmentId, recordType: "ASSESSMENT_CORRECTED", previousValue: { score: current.score, category: current.category, notes: current.notes }, newValue: value, reason } });
    return updated;
  });
}
export async function listAssessmentAudit(caregiverId: string, patientId: string) {
  await requireCaregiverPatientAccess(caregiverId, patientId);
  return prisma.cognitiveAuditEntry.findMany({ where: { caregiverId, patientId }, orderBy: { createdAt: "desc" }, take: 100 });
}

export async function createLocationHistory(patientId: string, input: { id?: unknown; latitude?: unknown; longitude?: unknown; accuracy?: unknown; source?: unknown; sessionId?: unknown; recordedAt?: unknown }) {
  await requirePatient(patientId);
  const patient = await prisma.user.findUnique({ where: { id: patientId }, select: { gpsSharing: true } });
  if (!patient?.gpsSharing) throw new Error("GPS location sharing is disabled.");
  const { latitude, longitude, accuracy } = input;
  if (typeof input.id !== "string" || !/^[A-Za-z0-9_-]{8,100}$/.test(input.id)) throw new Error("A stable client location ID is required.");
  if (typeof latitude !== "number" || latitude < -90 || latitude > 90 || typeof longitude !== "number" || longitude < -180 || longitude > 180) throw new Error("Invalid coordinates.");
  if (accuracy !== undefined && accuracy !== null && (typeof accuracy !== "number" || accuracy < 0 || accuracy > 100000)) throw new Error("Invalid location accuracy.");
  const recordedAt = new Date(String(input.recordedAt ?? ""));
  if (!Number.isFinite(recordedAt.getTime()) || recordedAt.getTime() > Date.now() + 5 * 60_000 || recordedAt.getTime() < Date.now() - 30 * 24 * 60 * 60_000) throw new Error("Location timestamp must be within the last 30 days.");
  return prisma.$transaction(async tx => {
    const existing = await tx.patientLocationHistory.findUnique({ where: { id: input.id as string } });
    if (existing) {
      if (existing.patientId !== patientId) throw new Error("Location record ID is already in use.");
      return existing;
    }
    const history = await tx.patientLocationHistory.create({ data: { id: input.id as string, patientId, latitude, longitude, accuracy: accuracy as number | null ?? null, source: typeof input.source === "string" ? input.source.slice(0, 50) : null, sessionId: typeof input.sessionId === "string" ? input.sessionId.slice(0, 100) : null, recordedAt } });
    const latest = await tx.patientLocation.findUnique({ where: { patientId }, select: { updatedAt: true } });
    if (!latest) await tx.patientLocation.create({ data: { patientId, latitude, longitude, accuracy: accuracy as number | null ?? null, updatedAt: recordedAt } });
    else if (recordedAt > latest.updatedAt) await tx.patientLocation.update({ where: { patientId }, data: { latitude, longitude, accuracy: accuracy as number | null ?? null, updatedAt: recordedAt } });
    return history;
  });
}
export async function getLocationHistory(caregiverId: string, patientId: string, from?: string, to?: string, take = 100) {
  const patient = await requireCaregiverPatientAccess(caregiverId, patientId);
  if (!patient.gpsSharing) throw new Error("GPS location sharing is disabled.");
  const end = to ? new Date(to) : new Date();
  const start = from ? new Date(from) : new Date(end.getTime() - 24 * 60 * 60_000);
  if (!Number.isFinite(start.getTime()) || !Number.isFinite(end.getTime()) || start > end || end.getTime() - start.getTime() > 30 * 24 * 60 * 60_000) throw new Error("Choose a valid date range of 30 days or less.");
  return prisma.patientLocationHistory.findMany({ where: { patientId, recordedAt: { gte: start, lte: end } }, orderBy: { recordedAt: "desc" }, take: Math.min(Math.max(Math.trunc(take) || 100, 1), 500) });
}

export async function purgeExpiredLocationHistory() {
  return prisma.patientLocationHistory.deleteMany({ where: { recordedAt: { lt: new Date(Date.now() - 30 * 24 * 60 * 60_000) } } });
}
