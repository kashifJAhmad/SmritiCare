export type UserRole = "PATIENT" | "CAREGIVER";

export interface MedicalDocument {
  id: string; patientId: string; uploaderId: string; title: string; documentType: string;
  doctorName: string | null; hospitalName: string | null; documentDate: string | null;
  mimeType: string; fileSize: number; notes: string | null; createdAt: string; updatedAt: string; deletedAt: string | null;
}
export interface MedicalDocumentUpload {
  patientId?: string; file: File; title: string; documentType: string; doctorName?: string; hospitalName?: string; documentDate?: string; notes?: string;
}
export interface DoctorAppointment {
  id: string; patientId: string; doctorName: string; hospitalName: string | null; specialty: string | null;
  appointmentDate: string; address: string | null; contactNumber: string | null; notes: string | null;
  status: "UPCOMING" | "COMPLETED" | "CANCELLED"; createdAt: string; updatedAt: string; deletedAt: string | null;
}
export type CreateAppointmentRequest = Pick<DoctorAppointment, "doctorName" | "appointmentDate"> & Partial<Pick<DoctorAppointment, "patientId" | "hospitalName" | "specialty" | "address" | "contactNumber" | "notes" | "status">>;
export type UpdateAppointmentRequest = Partial<Omit<CreateAppointmentRequest, "patientId">>;
export interface MedicalPermissionUpdate { canViewDocuments: boolean; canUploadDocuments: boolean; canDownloadDocuments: boolean; canManageAppointments: boolean; canDeleteDocuments: boolean; }
export interface MedicalAccessGrant { caregiver: Pick<UserProfile, "id" | "fullName" | "email">; active: boolean; permissions: MedicalPermissionUpdate; grantedAt: string | null; revokedAt: string | null; }

export interface UserProfile {
  id: string;
  fullName: string;
  email: string;
  role: UserRole;
  age: number | null;
  phone: string | null;
  dateOfBirth: string | null;
  gender: string | null;
  address: string | null;
  city: string | null;
  bloodGroup: string | null;
  medicalNotes: string | null;
  profileImageUrl: string | null;
  language: string;
  caregiverName: string | null;
  caregiverAccess: boolean;
  gpsSharing: boolean;
  textSize: string;
  createdAt: string;
  updatedAt: string;
}

export type UpdateProfileInput = Partial<
  Pick<
    UserProfile,
    | "fullName"
    | "age"
    | "phone"
    | "dateOfBirth"
    | "gender"
    | "address"
    | "city"
    | "bloodGroup"
    | "medicalNotes"
    | "profileImageUrl"
    | "language"
    | "caregiverName"
    | "caregiverAccess"
    | "gpsSharing"
    | "textSize"
  >
>;

export interface AuthResponse {
  token: string;
  user: UserProfile;
}

export type RepeatType = "NONE" | "DAILY" | "WEEKLY" | "MONTHLY";

export interface TaskItem {
  id: string;
  userId: string;
  title: string;
  description: string | null;
  category: string | null;
  scheduledAt: string;
  completed: boolean;
  reminderEnabled: boolean;
  repeatType: RepeatType;
  createdAt: string;
  updatedAt: string;
}

export interface TaskInput {
  title: string;
  description?: string;
  category?: string;
  scheduledAt: string;
  reminderEnabled: boolean;
  repeatType: RepeatType;
}

export interface MemoryItem {
  id: string;
  createdById?: string | null;
  updatedById?: string | null;
  createdByRole?: UserRole | null;
  userId: string;
  title: string;
  description: string | null;
  category: string | null;
  type: string;
  imageUrl: string | null;
  audioUrl: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MemoryInput {
  title: string;
  description: string;
  category?: string;
}

export type AlertStatus = "ACTIVE" | "ACKNOWLEDGED" | "RESOLVED";

export interface AlertItem {
  id: string;
  patientId: string;
  caregiverId: string;
  category: string;
  typeLabel: string;
  title: string;
  description: string;
  badge: string;
  status: AlertStatus;
  sourceType: string;
  sourceId: string | null;
  createdAt: string;
  acknowledgedAt: string | null;
  resolvedAt: string | null;
}

export interface EmergencyContact {
  id: string;
  name: string;
  relationship: string;
  phone: string;
  createdAt: string;
  updatedAt: string;
}

export interface CaregiverConnection {
  id: string;
  caregiverId: string;
  patientId: string;
  patient?: UserProfile;
  caregiver?: UserProfile;
  createdAt: string;
  updatedAt: string;
}

export interface CaregiverConnectionRequest {
  id: string;
  caregiverId: string;
  patientId: string;
  status: "PENDING" | "ACCEPTED" | "REJECTED" | "CANCELLED" | "DISCONNECTED";
  requestedAt: string;
  caregiver?: Pick<UserProfile, "id" | "fullName" | "profileImageUrl">;
  patient?: Pick<UserProfile, "id" | "fullName">;
}

export interface ApiEnvelope<T> {
  success: boolean;
  message?: string;
  data?: T;
}
