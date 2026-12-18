import { Request, Response } from "express";
import { prisma } from "../config/database";
import { requireCaregiverPatientAccess } from "../services/caregiverAccess.service";
import { UserRole } from "@prisma/client";
import {
  createMemoryObjectKey,
  deleteMemoryObject,
  serializeMemoryMedia,
  uploadMemoryObject,
} from "../services/storage.service";

const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const audioTypes = new Set(["audio/m4a", "audio/mp4", "audio/aac", "audio/webm", "audio/mpeg", "audio/wav", "audio/x-m4a"]);

export async function uploadMemoryMediaController(req: Request, res: Response) {
  const file = req.file;
  const actorId = req.userId;
  if (!actorId) return res.status(401).json({ success: false, message: "Authentication required." });
  const patientId = typeof req.params.patientId === "string" ? req.params.patientId : actorId;
  if (!file || !file.buffer || file.size <= 0) return res.status(400).json({ success: false, message: "No photo or audio file was uploaded." });
  if (file.size > 25 * 1024 * 1024) return res.status(400).json({ success: false, message: "File size must not exceed 25 MB." });

  const title = typeof req.body.title === "string" ? req.body.title.trim() : "";
  const description = typeof req.body.description === "string" ? req.body.description.trim() : "";
  const category = typeof req.body.category === "string" ? req.body.category.trim() : "";
  const type = typeof req.body.type === "string" ? req.body.type.trim() : "";
  const requestedMemoryId = typeof req.body.memoryId === "string" ? req.body.memoryId.trim() : "";
  if (requestedMemoryId && !/^[A-Za-z0-9_-]{8,80}$/.test(requestedMemoryId)) {
    return res.status(400).json({ success: false, message: "Invalid memory upload ID." });
  }
  if (!title) return res.status(400).json({ success: false, message: "Memory title is required." });
  if (type !== "photo" && type !== "voice") return res.status(400).json({ success: false, message: "Memory type must be photo or voice." });
  if ((type === "photo" && !imageTypes.has(file.mimetype)) || (type === "voice" && !audioTypes.has(file.mimetype))) {
    return res.status(400).json({ success: false, message: "The selected file type does not match the memory type." });
  }

  let objectKey: string | undefined;
  let persisted = false;
  try {
    const actor = await prisma.user.findUnique({ where: { id: actorId }, select: { role: true } });
    if (!actor) return res.status(401).json({ success: false, message: "Authentication required." });
    if (patientId !== actorId) {
      if (actor.role !== UserRole.CAREGIVER) return res.status(403).json({ success: false, message: "Only a caregiver can upload to a patient's gallery." });
      await requireCaregiverPatientAccess(actorId, patientId);
    }

    // A retry after a committed upload returns the original patient-owned
    // memory rather than creating a second row/object.
    if (requestedMemoryId) {
      const existing = await prisma.memory.findUnique({ where: { id: requestedMemoryId } });
      if (existing) {
        if (
          existing.userId !== patientId ||
          existing.createdById !== actorId ||
          existing.type !== type ||
          existing.title !== title ||
          existing.description !== (description || null) ||
          existing.category !== (category || null)
        ) {
          return res.status(409).json({ success: false, message: "This upload ID was already saved with different details. Refresh the memory list before trying again." });
        }
        return res.status(200).json({ success: true, message: "Memory was already saved.", memory: await serializeMemoryMedia(existing) });
      }
    }

    objectKey = createMemoryObjectKey(patientId, file.mimetype);
    await uploadMemoryObject(objectKey, file.buffer, file.mimetype, patientId);
    const memory = await prisma.memory.create({
      data: {
        ...(requestedMemoryId ? { id: requestedMemoryId } : {}),
        userId: patientId,
        createdById: actorId,
        updatedById: actorId,
        createdByRole: actor.role,
        title,
        description: description || null,
        category: category || null,
        type,
        imageUrl: type === "photo" ? objectKey : null,
        audioUrl: type === "voice" ? objectKey : null,
      },
    });
    persisted = true;
    return res.status(201).json({ success: true, message: "Memory saved successfully.", memory: await serializeMemoryMedia(memory) });
  } catch (error) {
    if (objectKey && !persisted) {
      try { await deleteMemoryObject(objectKey, patientId); } catch { /* Best-effort cleanup; do not expose storage details. */ }
    }

    // Concurrent retries can race past the initial lookup. The unique Memory
    // ID is the idempotency guard; only return the winning row to its creator.
    if (requestedMemoryId && error && typeof error === "object" && "code" in error && error.code === "P2002") {
      try {
        const existing = await prisma.memory.findUnique({ where: { id: requestedMemoryId } });
        if (
          existing &&
          existing.userId === patientId &&
          existing.createdById === actorId &&
          existing.type === type &&
          existing.title === title &&
          existing.description === (description || null) &&
          existing.category === (category || null)
        ) {
          return res.status(200).json({ success: true, message: "Memory was already saved.", memory: await serializeMemoryMedia(existing) });
        }
      } catch {
        // Fall through to a generic error without exposing database details.
      }
    }
    return res.status(500).json({ success: false, message: "Unable to upload memory." });
  }
}
