import { UserRole } from "@prisma/client";
import { prisma } from "../config/database";

export const MEDICAL_PERMISSIONS = [
  "canViewDocuments",
  "canUploadDocuments",
  "canDownloadDocuments",
  "canManageAppointments",
  "canDeleteDocuments",
] as const;
export type MedicalPermission = typeof MEDICAL_PERMISSIONS[number];
export type MedicalPermissionSet = Record<MedicalPermission, boolean>;

export function validatePermissions(value: unknown): MedicalPermissionSet {
  if (!value || typeof value !== "object" || Array.isArray(value)) throw new Error("Permission settings are required.");
  const input = value as Record<string, unknown>;
  for (const key of Object.keys(input)) if (!(MEDICAL_PERMISSIONS as readonly string[]).includes(key)) throw new Error("Unknown medical permission.");
  for (const key of MEDICAL_PERMISSIONS) if (input[key] !== undefined && typeof input[key] !== "boolean") throw new Error("Medical permissions must be true or false.");
  return Object.fromEntries(MEDICAL_PERMISSIONS.map(key => [key, input[key] === true])) as MedicalPermissionSet;
}

export async function listPatientMedicalAccess(patientId: string) {
  const patient = await prisma.user.findUnique({ where: { id: patientId }, select: { id: true, role: true } });
  if (!patient || patient.role !== UserRole.PATIENT) throw new Error("Only patients can manage medical access.");
  const connections = await prisma.caregiverPatient.findMany({
    where: { patientId },
    select: { caregiverId: true, caregiver: { select: { id: true, fullName: true, email: true } } },
  });
  const grants = await prisma.medicalAccessGrant.findMany({ where: { patientId } });
  const byCaregiver = new Map(grants.map(grant => [grant.caregiverId, grant]));
  return connections.map(({ caregiverId, caregiver }) => {
    const grant = byCaregiver.get(caregiverId);
    return { caregiver, active: !!grant && !grant.revokedAt, permissions: grant ? Object.fromEntries(MEDICAL_PERMISSIONS.map(key => [key, grant[key]])) : Object.fromEntries(MEDICAL_PERMISSIONS.map(key => [key, false])), grantedAt: grant?.grantedAt ?? null, revokedAt: grant?.revokedAt ?? null };
  });
}

/** Return a caregiver's current permissions for one patient after verifying the
 * authenticated account is a caregiver with an active connection to them. */
export async function getCaregiverMedicalPermissions(patientId: string, caregiverId: string) {
  const caregiver = await prisma.user.findUnique({ where: { id: caregiverId }, select: { id: true, role: true } });
  if (!caregiver || caregiver.role !== UserRole.CAREGIVER) throw new Error("Medical access is not authorized.");
  const connection = await prisma.caregiverPatient.findUnique({
    where: { caregiverId_patientId: { caregiverId, patientId } },
    select: { id: true },
  });
  if (!connection) throw new Error("Medical access is not authorized.");
  const grant = await prisma.medicalAccessGrant.findUnique({
    where: { patientId_caregiverId: { patientId, caregiverId } },
  });
  const active = !!grant && !grant.revokedAt;
  const permissions = Object.fromEntries(
    MEDICAL_PERMISSIONS.map((key) => [key, active && grant[key] === true]),
  ) as MedicalPermissionSet;
  return { active, permissions, grantedAt: active ? grant.grantedAt : null };
}

export async function setPatientMedicalAccess(patientId: string, caregiverId: string, permissions: MedicalPermissionSet) {
  const patient = await prisma.user.findUnique({ where: { id: patientId }, select: { id: true, role: true } });
  if (!patient || patient.role !== UserRole.PATIENT) throw new Error("Only patients can manage medical access.");
  const caregiver = await prisma.user.findUnique({ where: { id: caregiverId }, select: { id: true, role: true } });
  if (!caregiver || caregiver.role !== UserRole.CAREGIVER) throw new Error("Caregiver not found.");
  const connection = await prisma.caregiverPatient.findUnique({ where: { caregiverId_patientId: { caregiverId, patientId } }, select: { id: true } });
  if (!connection) throw new Error("Caregiver is not connected to this patient.");
  return prisma.medicalAccessGrant.upsert({
    where: { patientId_caregiverId: { patientId, caregiverId } },
    create: { patientId, caregiverId, ...permissions },
    update: { ...permissions, revokedAt: null },
  });
}

export async function revokePatientMedicalAccess(patientId: string, caregiverId: string) {
  const patient = await prisma.user.findUnique({ where: { id: patientId }, select: { id: true, role: true } });
  if (!patient || patient.role !== UserRole.PATIENT) throw new Error("Only patients can manage medical access.");
  const grant = await prisma.medicalAccessGrant.findUnique({ where: { patientId_caregiverId: { patientId, caregiverId } } });
  if (!grant) return { revoked: false };
  if (grant.revokedAt) return { revoked: true, alreadyRevoked: true };
  await prisma.medicalAccessGrant.update({ where: { patientId_caregiverId: { patientId, caregiverId } }, data: { revokedAt: new Date(), ...Object.fromEntries(MEDICAL_PERMISSIONS.map(key => [key, false])) } });
  return { revoked: true };
}

export async function authorizeMedicalAccess(patientId: string, actorId: string, permission: MedicalPermission) {
  if (patientId === actorId) {
    const patient = await prisma.user.findUnique({ where: { id: patientId }, select: { role: true } });
    if (patient?.role === UserRole.PATIENT) return { patientId, caregiverId: null };
  }
  const caregiver = await prisma.user.findUnique({ where: { id: actorId }, select: { role: true } });
  if (caregiver?.role !== UserRole.CAREGIVER) throw new Error("Medical access is not authorized.");
  const connection = await prisma.caregiverPatient.findUnique({ where: { caregiverId_patientId: { caregiverId: actorId, patientId } }, select: { id: true } });
  if (!connection) throw new Error("Medical access is not authorized.");
  const grant = await prisma.medicalAccessGrant.findUnique({ where: { patientId_caregiverId: { patientId, caregiverId: actorId } } });
  if (!grant || grant.revokedAt || !grant[permission]) throw new Error("Medical access is not authorized.");
  return { patientId, caregiverId: actorId };
}
