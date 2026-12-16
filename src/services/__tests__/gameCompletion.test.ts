jest.mock("../../database/repositories/gameRepository", () => ({
  saveGameResultLocally: jest.fn(),
  saveCognitiveScoreLocally: jest.fn(),
}));
jest.mock("../syncManager", () => ({
  syncManager: { triggerSync: jest.fn().mockResolvedValue(undefined) },
}));

import { saveCognitiveScoreLocally, saveGameResultLocally } from "../../database/repositories/gameRepository";
import { syncManager } from "../syncManager";
import { saveGameCompletion } from "../gameCompletion";

const mockSaveGame = jest.mocked(saveGameResultLocally);
const mockSaveScore = jest.mocked(saveCognitiveScoreLocally);
const mockTriggerSync = jest.mocked(syncManager.triggerSync);

describe("saveGameCompletion", () => {
  beforeEach(() => jest.clearAllMocks());

  it("waits for both local records before starting upload", async () => {
    let resolveGame!: () => void;
    mockSaveGame.mockImplementation(() => new Promise(resolve => { resolveGame = () => resolve({} as any); }));
    mockSaveScore.mockResolvedValue({} as any);

    const pending = saveGameCompletion(
      { userId: "patient-1", gameName: "guess-food", score: 96 },
      { userId: "patient-1", score: 96 },
    );
    await Promise.resolve();
    expect(mockTriggerSync).not.toHaveBeenCalled();

    resolveGame();
    await pending;
    expect(mockTriggerSync).toHaveBeenCalledTimes(1);
  });

  it("still syncs a successfully queued record when its companion save fails", async () => {
    mockSaveGame.mockResolvedValue({} as any);
    mockSaveScore.mockRejectedValue(new Error("score save failed"));

    await expect(saveGameCompletion(
      { userId: "patient-1", gameName: "guess-food", score: 96 },
      { userId: "patient-1", score: 96 },
    )).rejects.toThrow("score save failed");
    expect(mockTriggerSync).toHaveBeenCalledTimes(1);
  });
});
