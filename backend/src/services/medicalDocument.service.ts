import { randomUUID } from "crypto";
import { prisma } from "../config/database";
import { authorizeMedicalAccess } from "./medicalAccess.service";
import {
  createMedicalDocumentObjectKey,
  deleteMedicalDocumentObject,
  resolveMedicalDocument,
  uploadMedicalDocumentObject,
} from "./storage.service";

const LIMIT = 20 * 1024 * 1024;
const MIME = new Set(["application/pdf", "image/jpeg", "image/png"]);

export class MedicalDocumentServiceError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message);
    this.name = "MedicalDocumentServiceError";
  }
}

type MedicalAction = "canViewDocuments" | "canUploadDocuments" | "canDownloadDocuments" | "canDeleteDocuments";

async function actorAccess(patientId: string, actorId: string, permission: MedicalAction) {
  try {
    return await authorizeMedicalAccess(patientId, actorId, permission);
  } catch (error) {
    if (error instanceof Error && error.message.toLowerCase().includes("not authorized")) {
      throw new MedicalDocumentServiceError(403, "FORBIDDEN", "You do not have permission to access this medical document.");
    }
    throw error;
  }
}

function clean(input: unknown, max: number): string | null {
  if (input == null || input === "") return null;
  if (typeof input !== "string" || input.trim().length > max) {
    throw new MedicalDocumentServiceError(400, "INVALID_METADATA", "Invalid document metadata.");
  }
  return input.trim() || null;
}

async function cleanupNewObject(key: string, patientId: string): Promise<void> {
  try {
    await deleteMedicalDocumentObject(key, patientId);
  } catch {
    // Do not log private object keys or patient identifiers.
    console.warn("[MedicalDocument] Temporary upload cleanup failed.");
  }
}

export async function uploadDocument(actorId: string, input: {
  patientId?: unknown;
  file?: Express.Multer.File;
  title?: unknown;
  documentType?: unknown;
  doctorName?: unknown;
  hospitalName?: unknown;
  documentDate?: unknown;
  notes?: unknown;
}) {
  if (!input.file?.buffer?.length || input.file.size > LIMIT) {
    throw new MedicalDocumentServiceError(400, "INVALID_FILE", "Document is missing or exceeds the 20 MB limit.");
  }
  if (!MIME.has(input.file.mimetype)) {
    throw new MedicalDocumentServiceError(415, "UNSUPPORTED_MEDIA_TYPE", "Only PDF, JPEG, and PNG documents are supported.");
  }

  const title = clean(input.title, 160);
  const documentType = clean(input.documentType, 60);
  if (!title || !documentType) {
    throw new MedicalDocumentServiceError(400, "INVALID_METADATA", "Document title and category are required.");
  }
  const date = input.documentDate ? new Date(String(input.documentDate)) : null;
  if (input.documentDate && (!date || !Number.isFinite(date.getTime()))) {
    throw new MedicalDocumentServiceError(400, "INVALID_METADATA", "Invalid document date.");
  }
  const patientId = input.patientId === undefined || input.patientId === "" ? actorId : clean(input.patientId, 128);
  if (!patientId) throw new MedicalDocumentServiceError(400, "INVALID_OWNER", "Patient ID is required.");

  // The authenticated actor and required caregiver permission are checked before S3.
  await actorAccess(patientId, actorId, "canUploadDocuments");
  const key = createMedicalDocumentObjectKey(patientId, input.file.mimetype);
  try {
    await uploadMedicalDocumentObject(key, input.file.buffer, input.file.mimetype, patientId);
  } catch {
    // PutObject may have succeeded even if its response was lost. This key is
    // unique to this request, so deleting it cannot affect an existing object.
    await cleanupNewObject(key, patientId);
    throw new MedicalDocumentServiceError(502, "STORAGE_UNAVAILABLE", "Private document storage is temporarily unavailable. Please retry.");
  }

  const id = randomUUID();
  try {
    return await prisma.medicalDocument.create({
      data: {
        id,
        patientId,
        uploaderId: actorId,
        title,
        documentType,
        doctorName: clean(input.doctorName, 160),
        hospitalName: clean(input.hospitalName, 160),
        documentDate: date,
        storageKey: key,
        mimeType: input.file.mimetype,
        fileSize: input.file.size,
        notes: clean(input.notes, 5000),
      },
    });
  } catch {
    // A failed Prisma response may be ambiguous. Re-read the generated ID and
    // preserve the object if the DB committed despite the error response.
    let persisted;
    try {
      persisted = await prisma.medicalDocument.findUnique({ where: { id } });
    } catch {
      throw new MedicalDocumentServiceError(503, "DATABASE_UNAVAILABLE", "Document metadata could not be confirmed. Please retry safely.");
    }
    if (persisted) return persisted;

    await cleanupNewObject(key, patientId);
    throw new MedicalDocumentServiceError(503, "DATABASE_UNAVAILABLE", "Document metadata could not be saved. Please retry safely.");
  }
}

export async function listDocuments(actorId: string, patientId = actorId) {
  await actorAccess(patientId, actorId, "canViewDocuments");
  return prisma.medicalDocument.findMany({
    where: { patientId, deletedAt: null },
    orderBy: [{ documentDate: "desc" }, { createdAt: "desc" }],
  });
}

export async function getDocument(actorId: string, id: string) {
  const record = await prisma.medicalDocument.findFirst({ where: { id, deletedAt: null } });
  if (!record) throw new MedicalDocumentServiceError(404, "DOCUMENT_NOT_FOUND", "Medical document not found.");
  await actorAccess(record.patientId, actorId, "canViewDocuments");
  return record;
}

export async function downloadDocument(actorId: string, id: string) {
  const record = await prisma.medicalDocument.findFirst({ where: { id, deletedAt: null } });
  if (!record) throw new MedicalDocumentServiceError(404, "DOCUMENT_NOT_FOUND", "Medical document not found.");
  await actorAccess(record.patientId, actorId, "canDownloadDocuments");
  return { document: record, url: await resolveMedicalDocument(record.storageKey, record.patientId) };
}

export async function updateDocument(actorId: string, id: string, input: Record<string, unknown>) {
  const record = await prisma.medicalDocument.findFirst({ where: { id, deletedAt: null } });
  if (!record) throw new MedicalDocumentServiceError(404, "DOCUMENT_NOT_FOUND", "Medical document not found.");
  await actorAccess(record.patientId, actorId, "canViewDocuments");
  const data: Record<string, unknown> = {};
  for (const key of ["title", "documentType", "doctorName", "hospitalName", "notes"] as const) {
    if (input[key] !== undefined) data[key] = clean(input[key], key === "notes" ? 5000 : 160);
  }
  if (input.documentDate !== undefined) {
    const date = input.documentDate ? new Date(String(input.documentDate)) : null;
    if (date && !Number.isFinite(date.getTime())) {
      throw new MedicalDocumentServiceError(400, "INVALID_METADATA", "Invalid document date.");
    }
    data.documentDate = date;
  }
  if (input.patientId !== undefined || input.storageKey !== undefined || input.mimeType !== undefined) {
    throw new MedicalDocumentServiceError(400, "IMMUTABLE_FIELDS", "Ownership and storage fields cannot be changed.");
  }
  return prisma.medicalDocument.update({ where: { id }, data });
}

export async function archiveDocument(actorId: string, id: string) {
  const record = await prisma.medicalDocument.findFirst({ where: { id, deletedAt: null } });
  if (!record) throw new MedicalDocumentServiceError(404, "DOCUMENT_NOT_FOUND", "Medical document not found.");
  await actorAccess(record.patientId, actorId, "canDeleteDocuments");
  return prisma.medicalDocument.update({ where: { id }, data: { deletedAt: new Date() } });
}
