import { getDatabase } from "../../sqlite";
import { upsertServerMemories } from "../memoryRepository";

jest.mock("../../sqlite", () => ({ getDatabase: jest.fn() }));

describe("upsertServerMemories", () => {
  const getDatabaseMock = getDatabase as jest.MockedFunction<typeof getDatabase>;
  const db = {
    getFirstAsync: jest.fn(),
    runAsync: jest.fn(),
  };

  beforeEach(() => {
    jest.clearAllMocks();
    getDatabaseMock.mockResolvedValue(db as never);
  });

  it("applies a server soft-delete to a synchronized local memory", async () => {
    db.getFirstAsync.mockResolvedValue({ syncStatus: "SYNCED", userId: "patient-1" } as never);

    await upsertServerMemories("patient-1", [{
      id: "memory-1",
      userId: "patient-1",
      deletedAt: "2026-12-17T10:00:00.000Z",
      updatedAt: "2026-12-17T10:00:00.000Z",
    }]);

    expect(db.runAsync).toHaveBeenCalledTimes(1);
    expect(db.runAsync.mock.calls[0][0]).toContain("SET is_deleted = 1, sync_status = 'SYNCED'");
    expect(db.runAsync.mock.calls[0].slice(1)).toEqual([
      "2026-12-17T10:00:00.000Z",
      "memory-1",
      "patient-1",
    ]);
  });

  it("does not apply a tombstone belonging to another account", async () => {
    db.getFirstAsync.mockResolvedValue({ syncStatus: "SYNCED", userId: "patient-2" } as never);

    await upsertServerMemories("patient-1", [{
      id: "memory-1",
      userId: "patient-2",
      deletedAt: "2026-12-17T10:00:00.000Z",
    }]);

    expect(db.runAsync).not.toHaveBeenCalled();
  });

  it("preserves a pending local operation until its server push is resolved", async () => {
    db.getFirstAsync.mockResolvedValue({ syncStatus: "PENDING", userId: "patient-1" } as never);

    await upsertServerMemories("patient-1", [{
      id: "memory-1",
      userId: "patient-1",
      deletedAt: "2026-12-17T10:00:00.000Z",
    }]);

    expect(db.runAsync).not.toHaveBeenCalled();
  });
});
