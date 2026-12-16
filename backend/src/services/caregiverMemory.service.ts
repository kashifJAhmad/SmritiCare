import { prisma } from "../config/database";
import { requireCaregiverPatientAccess } from "./caregiverAccess.service";
import { deleteMemoryObject, getMemoryMediaObjectKeys, isOwnedMemoryObjectKey } from "./storage.service";

export async function softDeleteCaregiverMemory(caregiverId: string, patientId: string, memoryId: string) {
  await requireCaregiverPatientAccess(caregiverId, patientId);
  const now = new Date();
  await prisma.$transaction(async tx => {
    const existing = await tx.memory.findFirst({ where: { id: memoryId, userId: patientId, deletedAt: null } });
    if (!existing) throw new Error("Memory not found.");
    const keys = getMemoryMediaObjectKeys(existing).filter((key): key is string => Boolean(key));
    await tx.memory.update({ where: { id: memoryId }, data: { deletedAt: now, updatedById: caregiverId } });
    if (keys.length) await tx.memoryMediaDeletion.createMany({ data: keys.map(objectKey => ({ userId: patientId, memoryId, objectKey })), skipDuplicates: true });
  });
  const pending = await prisma.memoryMediaDeletion.findMany({ where: { userId: patientId, memoryId, deletedAt: null } });
  for (const item of pending) {
    try {
      if (!isOwnedMemoryObjectKey(item.objectKey, patientId)) throw new Error("Invalid memory media reference.");
      await deleteMemoryObject(item.objectKey, patientId);
      await prisma.memoryMediaDeletion.update({ where: { id: item.id }, data: { deletedAt: new Date(), attempts: { increment: 1 }, lastError: null } });
    } catch {
      await prisma.memoryMediaDeletion.update({ where: { id: item.id }, data: { attempts: { increment: 1 }, lastError: "S3 object deletion failed; retry pending." } });
    }
  }
  return { id: memoryId, deleted: true, mediaCleanupPending: pending.length > 0 && (await prisma.memoryMediaDeletion.count({ where: { userId: patientId, memoryId, deletedAt: null } })) > 0 };
}
