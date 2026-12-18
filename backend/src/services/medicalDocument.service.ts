import { randomUUID } from "crypto";
import { prisma } from "../config/database";
import { authorizeMedicalAccess } from "./medicalAccess.service";
import { createMedicalDocumentObjectKey, resolveMedicalDocument, uploadMedicalDocumentObject } from "./storage.service";

const LIMIT = 20 * 1024 * 1024;
const MIME = new Set(["application/pdf", "image/jpeg", "image/png"]);
const actorAccess = (patientId: string, actorId: string, permission: "canViewDocuments" | "canUploadDocuments" | "canDownloadDocuments" | "canDeleteDocuments") => authorizeMedicalAccess(patientId, actorId, permission);
function clean(input: unknown, max: number): string | null { if (input == null || input === "") return null; if (typeof input !== "string" || input.trim().length > max) throw new Error("Invalid document metadata."); return input.trim() || null; }

export async function uploadDocument(actorId: string, input: { patientId?: unknown; file?: Express.Multer.File; title?: unknown; documentType?: unknown; doctorName?: unknown; hospitalName?: unknown; documentDate?: unknown; notes?: unknown }) {
  if (!input.file?.buffer?.length || input.file.size > LIMIT) throw new Error("Document is missing or exceeds the 20 MB limit.");
  if (!MIME.has(input.file.mimetype)) throw new Error("Only PDF, JPEG, and PNG documents are supported.");
  const title = clean(input.title, 160); const documentType = clean(input.documentType, 60);
  if (!title || !documentType) throw new Error("Document title and category are required.");
  const date = input.documentDate ? new Date(String(input.documentDate)) : null;
  if (input.documentDate && (!date || !Number.isFinite(date.getTime()))) throw new Error("Invalid document date.");
  const patientId = input.patientId === undefined || input.patientId === "" ? actorId : clean(input.patientId, 128);
  if (!patientId) throw new Error("Patient ID is required.");
  await actorAccess(patientId, actorId, "canUploadDocuments");
  const key = createMedicalDocumentObjectKey(patientId, input.file.mimetype);
  await uploadMedicalDocumentObject(key, input.file.buffer, input.file.mimetype, patientId);
  try {
    return await prisma.medicalDocument.create({ data: { id: randomUUID(), patientId, uploaderId: actorId, title, documentType, doctorName: clean(input.doctorName, 160), hospitalName: clean(input.hospitalName, 160), documentDate: date, storageKey: key, mimeType: input.file.mimetype, fileSize: input.file.size, notes: clean(input.notes, 5000) } });
  } catch {
    // Keep the private object rather than risk deleting an object after an ambiguous database commit.
    throw new Error("Document metadata could not be saved. Please retry safely.");
  }
}

export async function listDocuments(actorId: string, patientId = actorId) {
  await actorAccess(patientId, actorId, "canViewDocuments");
  return prisma.medicalDocument.findMany({ where: { patientId, deletedAt: null }, orderBy: [{ documentDate: "desc" }, { createdAt: "desc" }] });
}
export async function getDocument(actorId: string, id: string) {
  const record = await prisma.medicalDocument.findFirst({ where: { id, deletedAt: null } });
  if (!record) throw new Error("Medical document not found.");
  await actorAccess(record.patientId, actorId, "canViewDocuments");
  return record;
}
export async function downloadDocument(actorId: string, id: string) {
  const record = await prisma.medicalDocument.findFirst({ where: { id, deletedAt: null } });
  if (!record) throw new Error("Medical document not found.");
  await actorAccess(record.patientId, actorId, "canDownloadDocuments");
  return { document: record, url: await resolveMedicalDocument(record.storageKey, record.patientId) };
}
export async function updateDocument(actorId: string, id: string, input: Record<string, unknown>) {
  const record = await prisma.medicalDocument.findFirst({ where: { id, deletedAt: null } });
  if (!record) throw new Error("Medical document not found.");
  await actorAccess(record.patientId, actorId, "canViewDocuments");
  const data: Record<string, unknown> = {};
  for (const key of ["title", "documentType", "doctorName", "hospitalName", "notes"] as const) if (input[key] !== undefined) data[key] = clean(input[key], key === "notes" ? 5000 : 160);
  if (input.documentDate !== undefined) { const date = input.documentDate ? new Date(String(input.documentDate)) : null; if (date && !Number.isFinite(date.getTime())) throw new Error("Invalid document date."); data.documentDate = date; }
  if (input.patientId !== undefined || input.storageKey !== undefined || input.mimeType !== undefined) throw new Error("Ownership and storage fields cannot be changed.");
  return prisma.medicalDocument.update({ where: { id }, data });
}
export async function archiveDocument(actorId: string, id: string) {
  const record = await prisma.medicalDocument.findFirst({ where: { id, deletedAt: null } });
  if (!record) throw new Error("Medical document not found.");
  await actorAccess(record.patientId, actorId, "canDeleteDocuments");
  return prisma.medicalDocument.update({ where: { id }, data: { deletedAt: new Date() } });
}
