import { prisma } from "../config/database";
import * as gameService from "./game.service";
import { normalizeProfileImageReference, serializeMemoriesMedia, serializeProfileImageUser } from "./storage.service";
import { deleteMemoryWithMedia } from "./memoryDeletion.service";
import { upsertAlert } from "./alert.service";

export type SyncOperation = "CREATE" | "UPDATE" | "DELETE";
export type SyncEntityType =
  | "GAME_RESULT"
  | "COGNITIVE_SCORE"
  | "MEMORY"
  | "TASK"
  | "PROFILE"
  | "ALERT";

export type SyncItemInput = {
  id: string; // queue item ID / client operation ID
  entityType: SyncEntityType;
  entityId: string;
  operation: SyncOperation;
  payload: any;
  clientTimestamp?: string;
};

export type SyncItemResult = {
  id: string;
  entityType: SyncEntityType;
  entityId: string;
  status: "SUCCESS" | "ERROR";
  serverId?: string;
  error?: string;
};

/** Refuse to let an offline client update another account's record by ID. */
async function assertRecordOwner(
  model: { findUnique: (args: any) => Promise<any> },
  entityId: string,
  userId: string,
  entityName: string,
) {
  const existing = await model.findUnique({ where: { id: entityId }, select: { userId: true } });
  if (existing && existing.userId !== userId) {
    throw new Error(`This ${entityName} belongs to another account.`);
  }
  return Boolean(existing);
}

/**
 * Process a batch of sync items from a client in a safe, idempotent manner.
 */
export async function processSyncPush(
  userId: string,
  items: SyncItemInput[]
): Promise<SyncItemResult[]> {
  const results: SyncItemResult[] = [];

  for (const item of items) {
    try {
      const payload = typeof item.payload === "string" ? JSON.parse(item.payload) : item.payload;

      switch (item.entityType) {
        case "GAME_RESULT": {
          const exists = await assertRecordOwner(prisma.gameResult, item.entityId, userId, "game result");
          if (item.operation !== "CREATE") {
            throw new Error("Game results are immutable and only support idempotent creation.");
          }
          let record;
          if (exists) {
            const existing = await prisma.gameResult.findUnique({ where: { id: item.entityId } });
            if (!existing) throw new Error("Game result could not be loaded for synchronization.");
            record = existing;
          } else {
            record = await gameService.recordGameResult(userId, {
                id: item.entityId,
                gameId: payload.gameId,
                gameName: payload.gameName,
                score: payload.score,
                duration: payload.duration ?? null,
                playedAt: payload.playedAt,
              });
          }

          results.push({
            id: item.id,
            entityType: item.entityType,
            entityId: item.entityId,
            status: "SUCCESS",
            serverId: record.id,
          });
          break;
        }

        case "COGNITIVE_SCORE": {
          const exists = await assertRecordOwner(prisma.cognitiveScore, item.entityId, userId, "cognitive score");
          if (item.operation !== "CREATE") {
            throw new Error("Cognitive scores are immutable and only support idempotent creation.");
          }
          let record;
          if (exists) {
            const existing = await prisma.cognitiveScore.findUnique({ where: { id: item.entityId } });
            if (!existing) throw new Error("Cognitive score could not be loaded for synchronization.");
            record = existing;
          } else {
            record = await gameService.recordCognitiveScore(userId, {
                id: item.entityId,
                score: payload.score,
                memory: payload.memory ?? null,
                attention: payload.attention ?? null,
                reaction: payload.reaction ?? null,
                recordedAt: payload.recordedAt,
              });
          }

          results.push({
            id: item.id,
            entityType: item.entityType,
            entityId: item.entityId,
            status: "SUCCESS",
            serverId: record.id,
          });
          break;
        }

        case "MEMORY": {
          if (item.operation === "DELETE") {
            await deleteMemoryWithMedia(userId, item.entityId, true);
            results.push({
              id: item.id,
              entityType: item.entityType,
              entityId: item.entityId,
              status: "SUCCESS",
            });
          } else {
            const existing = await prisma.memory.findFirst({ where: { id: item.entityId, userId } });
            const memory = existing
              ? await prisma.memory.update({
                  where: { id: existing.id },
                  data: {
                    title: payload.title,
                    description: payload.description ?? null,
                    category: payload.category ?? null,
                    // Media is changed only by the authenticated upload flow.
                    type: payload.type || existing.type,
                  },
                })
              : await prisma.memory.create({
                  data: {
                    id: item.entityId,
                    userId,
                    title: payload.title || "Untitled Memory",
                    description: payload.description ?? null,
                    category: payload.category ?? null,
                    imageUrl: null,
                    audioUrl: null,
                    type: payload.type || "text",
                    createdAt: payload.createdAt ? new Date(payload.createdAt) : new Date(),
                  },
                });

            results.push({
              id: item.id,
              entityType: item.entityType,
              entityId: item.entityId,
              status: "SUCCESS",
              serverId: memory.id,
            });
          }
          break;
        }

        case "TASK": {
          if (item.operation === "DELETE") {
            await prisma.task.deleteMany({
              where: { id: item.entityId, userId },
            });
            results.push({
              id: item.id,
              entityType: item.entityType,
              entityId: item.entityId,
              status: "SUCCESS",
            });
          } else {
            const exists = await assertRecordOwner(prisma.task, item.entityId, userId, "task");
            const scheduledAt = payload.scheduledAt
              ? new Date(payload.scheduledAt)
              : new Date();

            const task = exists
              ? await prisma.task.update({
              where: { id: item.entityId },
              data: {
                title: payload.title,
                description: payload.description ?? null,
                category: payload.category ?? null,
                scheduledAt,
                completed: Boolean(payload.completed),
                reminderEnabled: payload.reminderEnabled !== undefined ? Boolean(payload.reminderEnabled) : true,
                repeatType: payload.repeatType || "NONE",
              },
            })
              : await prisma.task.create({
              data: {
                id: item.entityId,
                userId,
                title: payload.title || "Untitled Task",
                description: payload.description ?? null,
                category: payload.category ?? null,
                scheduledAt,
                completed: Boolean(payload.completed),
                reminderEnabled: payload.reminderEnabled !== undefined ? Boolean(payload.reminderEnabled) : true,
                repeatType: payload.repeatType || "NONE",
                createdAt: payload.createdAt ? new Date(payload.createdAt) : new Date(),
              },
            });

            results.push({
              id: item.id,
              entityType: item.entityType,
              entityId: item.entityId,
              status: "SUCCESS",
              serverId: task.id,
            });
          }
          break;
        }

        case "PROFILE": {
          const updateData: Record<string, any> = {};
          if (payload.fullName !== undefined) updateData.fullName = payload.fullName;
          if (payload.age !== undefined) updateData.age = payload.age;
          if (payload.phone !== undefined) updateData.phone = payload.phone;
          if (payload.dateOfBirth !== undefined)
            updateData.dateOfBirth = payload.dateOfBirth ? new Date(payload.dateOfBirth) : null;
          if (payload.gender !== undefined) updateData.gender = payload.gender;
          if (payload.address !== undefined) updateData.address = payload.address;
          if (payload.city !== undefined) updateData.city = payload.city;
          if (payload.bloodGroup !== undefined) updateData.bloodGroup = payload.bloodGroup;
          if (payload.medicalNotes !== undefined) updateData.medicalNotes = payload.medicalNotes;
          if (payload.language !== undefined) updateData.language = payload.language;
          if (payload.textSize !== undefined) updateData.textSize = payload.textSize;
          if (payload.caregiverName !== undefined) updateData.caregiverName = payload.caregiverName;
          if (payload.caregiverAccess !== undefined) updateData.caregiverAccess = payload.caregiverAccess;
          if (payload.gpsSharing !== undefined) updateData.gpsSharing = payload.gpsSharing;
          if (payload.profileImageUrl !== undefined) {
            updateData.profileImageUrl = normalizeProfileImageReference(payload.profileImageUrl, userId);
          }

          const updatedUser = await prisma.user.update({
            where: { id: userId },
            data: updateData,
          });

          results.push({
            id: item.id,
            entityType: item.entityType,
            entityId: item.entityId,
            status: "SUCCESS",
            serverId: updatedUser.id,
          });
          break;
        }

        case "ALERT": {
          if (item.operation === "DELETE") {
            await prisma.alert.deleteMany({
              where: {
                id: item.entityId,
                OR: [{ caregiverId: userId }, { patientId: userId }],
              },
            });
            results.push({
              id: item.id,
              entityType: item.entityType,
              entityId: item.entityId,
              status: "SUCCESS",
            });
          } else {
            const status = payload.status || "ACTIVE";
            const updateData: Record<string, any> = {
              status,
            };
            if (payload.title) updateData.title = payload.title;
            if (payload.description !== undefined) updateData.description = payload.description;
            if (payload.category) updateData.category = payload.category;
            if (payload.typeLabel) updateData.typeLabel = payload.typeLabel;
            if (payload.badge) updateData.badge = payload.badge;
            if (payload.acknowledgedAt) {
              updateData.acknowledgedAt = new Date(payload.acknowledgedAt);
            } else if (status === "ACKNOWLEDGED") {
              updateData.acknowledgedAt = new Date();
            }
            if (payload.resolvedAt) {
              updateData.resolvedAt = new Date(payload.resolvedAt);
            } else if (status === "RESOLVED") {
              updateData.resolvedAt = new Date();
            }

            const alert = await upsertAlert(userId, {
              id: item.entityId,
              patientId: payload.patientId || userId,
              caregiverId: payload.caregiverId || userId,
              category: payload.category || "general",
              typeLabel: payload.typeLabel || "Alert",
              title: payload.title || "Alert",
              description: payload.description || "",
              badge: payload.badge || "Alert",
              status: status as any,
              sourceType: payload.sourceType,
              sourceId: payload.sourceId ?? null,
              createdAt: payload.createdAt ? new Date(payload.createdAt) : new Date(),
            });

            if (Object.keys(updateData).some((key) => key === "acknowledgedAt" || key === "resolvedAt")) {
              await prisma.alert.update({ where: { id: alert.id }, data: {
                ...(updateData.acknowledgedAt !== undefined ? { acknowledgedAt: updateData.acknowledgedAt } : {}),
                ...(updateData.resolvedAt !== undefined ? { resolvedAt: updateData.resolvedAt } : {}),
              } });
            }

            results.push({
              id: item.id,
              entityType: item.entityType,
              entityId: item.entityId,
              status: "SUCCESS",
              serverId: alert.id,
            });
          }
          break;
        }

        default:
          results.push({
            id: item.id,
            entityType: item.entityType,
            entityId: item.entityId,
            status: "ERROR",
            error: `Unsupported entity type: ${item.entityType}`,
          });
      }
    } catch (err) {
      results.push({
        id: item.id,
        entityType: item.entityType,
        entityId: item.entityId,
        status: "ERROR",
        error: err instanceof Error ? err.message : "Unknown error during sync",
      });
    }
  }

  return results;
}

/**
 * Fetch server updates modified since a specific timestamp for client pull sync.
 */
export async function processSyncPull(userId: string, sinceDate?: Date) {
  const filter = sinceDate ? { updatedAt: { gte: sinceDate } } : {};
  const filterCreatedAt = sinceDate ? { createdAt: { gte: sinceDate } } : {};

  const [memories, tasks, gameResults, cognitiveScores, profile, alerts] = await Promise.all([
    prisma.memory.findMany({
      where: { userId, ...filter },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.task.findMany({
      where: { userId, ...filter },
      orderBy: { updatedAt: "desc" },
    }),
    prisma.gameResult.findMany({
      where: { userId, ...filterCreatedAt },
      include: { game: true },
      orderBy: { playedAt: "desc" },
      take: 50,
    }),
    prisma.cognitiveScore.findMany({
      where: { userId, ...filterCreatedAt },
      orderBy: { recordedAt: "desc" },
      take: 30,
    }),
    prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        fullName: true,
        email: true,
        role: true,
        age: true,
        phone: true,
        dateOfBirth: true,
        gender: true,
        address: true,
        city: true,
        bloodGroup: true,
        medicalNotes: true,
        profileImageUrl: true,
        language: true,
        caregiverName: true,
        caregiverAccess: true,
        gpsSharing: true,
        textSize: true,
        updatedAt: true,
      },
    }),
    prisma.alert.findMany({
      where: {
        OR: [{ caregiverId: userId }, { patientId: userId }],
        ...filter,
      },
      orderBy: { updatedAt: "desc" },
      take: 50,
    }),
  ]);

  return {
    timestamp: new Date().toISOString(),
    memories: await serializeMemoriesMedia(memories),
    tasks,
    gameResults,
    cognitiveScores,
    profile: profile ? await serializeProfileImageUser(profile) : null,
    alerts,
  };
}
