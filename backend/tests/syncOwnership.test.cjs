const assert = require("node:assert/strict");
const { prisma } = require("../dist/config/database.js");
const { processSyncPush } = require("../dist/services/sync.service.js");

async function main() {
  const models = [
    [prisma.gameResult, "GAME_RESULT"],
    [prisma.cognitiveScore, "COGNITIVE_SCORE"],
    [prisma.task, "TASK"],
  ];
  const saved = models.map(([model]) => ({ model, findUnique: model.findUnique, update: model.update, create: model.create }));

  try {
    for (const [model, entityType] of models) {
      let writes = 0;
      model.findUnique = async () => ({ userId: "another-user" });
      model.update = async () => { writes++; throw new Error("must not update another user's record"); };
      model.create = async () => { writes++; throw new Error("must not create over another user's record"); };

      const [result] = await processSyncPush("current-user", [{
        id: `queue-${entityType}`,
        entityType,
        entityId: "foreign-record",
        operation: "UPDATE",
        payload: { title: "changed", score: 99 },
      }]);
      assert.equal(result.status, "ERROR", `${entityType} update must be rejected`);
      assert.match(result.error, /belongs to another account/);
      assert.equal(writes, 0, `${entityType} must not perform a write`);
    }
  } finally {
    for (const savedModel of saved) {
      savedModel.model.findUnique = savedModel.findUnique;
      savedModel.model.update = savedModel.update;
      savedModel.model.create = savedModel.create;
    }
  }

  console.log("PASS offline sync rejects cross-account game, cognitive-score, and task updates without writing");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
