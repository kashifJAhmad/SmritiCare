import { saveCognitiveScoreLocally, saveGameResultLocally } from "../database/repositories/gameRepository";
import { syncManager } from "./syncManager";

type GameResultInput = Parameters<typeof saveGameResultLocally>[0];
type CognitiveScoreInput = Parameters<typeof saveCognitiveScoreLocally>[0];

/** Persist both local records before starting the queue upload. */
export async function saveGameCompletion(gameResult: GameResultInput, cognitiveScore: CognitiveScoreInput): Promise<void> {
  const saves = await Promise.allSettled([
    saveGameResultLocally(gameResult),
    saveCognitiveScoreLocally(cognitiveScore),
  ]);

  // A successful record may already be queued even if its companion write failed.
  // Trigger sync after both writes settle so the queue cannot be read too early.
  await syncManager.triggerSync();

  const failedSave = saves.find((result): result is PromiseRejectedResult => result.status === "rejected");
  if (failedSave) throw failedSave.reason;
}
