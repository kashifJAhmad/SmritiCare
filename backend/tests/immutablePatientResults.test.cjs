const assert = require("node:assert/strict");
const { prisma } = require("../dist/config/database.js");
const games = require("../dist/services/game.service.js");
const { processSyncPush } = require("../dist/services/sync.service.js");

async function main() {
  const saved = {
    gameFindFirst: prisma.game.findFirst,
    gameCreate: prisma.game.create,
    gameResultFindUnique: prisma.gameResult.findUnique,
    gameResultCreate: prisma.gameResult.create,
    gameResultUpdate: prisma.gameResult.update,
    cognitiveFindUnique: prisma.cognitiveScore.findUnique,
    cognitiveCreate: prisma.cognitiveScore.create,
    cognitiveUpdate: prisma.cognitiveScore.update,
  };
  let assertions = 0;

  try {
    let gameResult = { id: "stable-game-id", userId: "patient-1", gameId: "game-1", score: 82, duration: 30 };
    let gameCreates = 0;
    let gameUpdates = 0;
    prisma.gameResult.findUnique = async () => gameResult;
    prisma.gameResult.create = async ({ data }) => { gameCreates++; gameResult = data; return gameResult; };
    prisma.gameResult.update = async () => { gameUpdates++; throw new Error("score must never be overwritten"); };
    const duplicate = await games.recordGameResult("patient-1", { id: "stable-game-id", score: 12, duration: 1 });
    assert.equal(duplicate.score, 82); assertions++;
    assert.equal(gameCreates, 0); assertions++;
    assert.equal(gameUpdates, 0); assertions++;
    console.log("PASS retrying a stable game result ID preserves the first server score");

    await assert.rejects(games.recordGameResult("patient-2", { id: "stable-game-id", score: 100 }), /belongs to another account/); assertions++;
    assert.equal(gameCreates, 0); assertions++;
    console.log("PASS another patient cannot claim or overwrite an existing game result ID");

    gameResult = null;
    prisma.game.findFirst = async () => ({ id: "game-1", name: "guess-food" });
    const inserted = await games.recordGameResult("patient-1", { id: "stable-game-id", gameName: "guess-food", score: 91 });
    assert.equal(inserted.id, "stable-game-id"); assertions++;
    assert.equal(inserted.userId, "patient-1"); assertions++;
    assert.equal(gameCreates, 1); assertions++;
    console.log("PASS new game result uses the stable client ID and authenticated owner");

    let cognitive = { id: "stable-score-id", userId: "patient-1", score: 76 };
    let cognitiveCreates = 0;
    let cognitiveUpdates = 0;
    prisma.cognitiveScore.findUnique = async () => cognitive;
    prisma.cognitiveScore.create = async ({ data }) => { cognitiveCreates++; cognitive = data; return cognitive; };
    prisma.cognitiveScore.update = async () => { cognitiveUpdates++; throw new Error("score must never be overwritten"); };
    const duplicateScore = await games.recordCognitiveScore("patient-1", { id: "stable-score-id", score: 100 });
    assert.equal(duplicateScore.score, 76); assertions++;
    assert.equal(cognitiveCreates, 0); assertions++;
    assert.equal(cognitiveUpdates, 0); assertions++;
    await assert.rejects(games.recordCognitiveScore("patient-2", { id: "stable-score-id", score: 100 }), /belongs to another account/); assertions++;
    console.log("PASS cognitive-score retries are idempotent and ownership-scoped");

    prisma.gameResult.findUnique = async () => ({ id: "stable-game-id", userId: "patient-1" });
    const [replayedSync] = await processSyncPush("patient-1", [{
      id: "queue-retry", entityType: "GAME_RESULT", entityId: "stable-game-id", operation: "CREATE", payload: { score: 100 },
    }]);
    assert.equal(replayedSync.status, "SUCCESS"); assertions++;
    assert.equal(gameUpdates, 0); assertions++;
    const [updateSync] = await processSyncPush("patient-1", [{
      id: "queue-update", entityType: "GAME_RESULT", entityId: "stable-game-id", operation: "UPDATE", payload: { score: 1 },
    }]);
    assert.equal(updateSync.status, "ERROR"); assertions++;
    assert.match(updateSync.error, /immutable/); assertions++;
    assert.equal(gameUpdates, 0); assertions++;
    console.log("PASS offline sync acknowledges duplicate creates but rejects score updates");

    console.log(`PASS immutable patient result checks (${assertions} assertions)`);
  } finally {
    prisma.game.findFirst = saved.gameFindFirst;
    prisma.game.create = saved.gameCreate;
    prisma.gameResult.findUnique = saved.gameResultFindUnique;
    prisma.gameResult.create = saved.gameResultCreate;
    prisma.gameResult.update = saved.gameResultUpdate;
    prisma.cognitiveScore.findUnique = saved.cognitiveFindUnique;
    prisma.cognitiveScore.create = saved.cognitiveCreate;
    prisma.cognitiveScore.update = saved.cognitiveUpdate;
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
