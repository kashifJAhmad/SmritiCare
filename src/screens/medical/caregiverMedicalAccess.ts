import type { MedicalPermissionUpdate } from "../../../web/src/api/types";

type ConnectionRow = { patientId?: string; id?: string; patient?: { id?: string; fullName?: string; email?: string }; name?: string; fullName?: string };
export type ConnectedPatient = { id: string; name: string; email: string };

export function normalizeConnectedPatients(rows: unknown[]): ConnectedPatient[] {
  return rows.flatMap(value => {
    if (!value || typeof value !== "object") return [];
    const row = value as ConnectionRow;
    const id = row.patientId || row.patient?.id;
    if (typeof id !== "string" || !id) return [];
    return [{ id, name: row.patient?.fullName || row.fullName || row.name || "Patient", email: row.patient?.email || "" }];
  });
}

export function caregiverMedicalActions(permissions: MedicalPermissionUpdate) {
  return {
    showDocuments: permissions.canViewDocuments || permissions.canUploadDocuments,
    canViewDocuments: permissions.canViewDocuments,
    canUploadDocuments: permissions.canUploadDocuments,
    canDownloadDocuments: permissions.canDownloadDocuments,
    canManageAppointments: permissions.canManageAppointments,
    canArchiveDocuments: permissions.canDeleteDocuments,
  };
}
