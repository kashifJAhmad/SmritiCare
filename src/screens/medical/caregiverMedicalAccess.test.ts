import { caregiverMedicalActions, normalizeConnectedPatients } from "./caregiverMedicalAccess";
import type { MedicalPermissionUpdate } from "../../../web/src/api/types";

const allDenied: MedicalPermissionUpdate = { canViewDocuments: false, canUploadDocuments: false, canDownloadDocuments: false, canManageAppointments: false, canDeleteDocuments: false };

describe("caregiver medical access presentation", () => {
  it("uses only server-provided connected patient IDs", () => {
    expect(normalizeConnectedPatients([
      { patientId: "patient-1", patient: { id: "patient-1", fullName: "A Patient", email: "patient@example.test" } },
      { patient: { fullName: "Missing ID" } },
      null,
    ])).toEqual([{ id: "patient-1", name: "A Patient", email: "patient@example.test" }]);
  });

  it("defaults all actions off and keeps each permission independent", () => {
    expect(caregiverMedicalActions(allDenied)).toEqual({ showDocuments: false, canViewDocuments: false, canUploadDocuments: false, canDownloadDocuments: false, canManageAppointments: false, canArchiveDocuments: false });
    expect(caregiverMedicalActions({ ...allDenied, canUploadDocuments: true })).toMatchObject({ showDocuments: true, canViewDocuments: false, canUploadDocuments: true, canDownloadDocuments: false, canManageAppointments: false, canArchiveDocuments: false });
    expect(caregiverMedicalActions({ ...allDenied, canManageAppointments: true })).toMatchObject({ showDocuments: false, canManageAppointments: true });
  });
});
