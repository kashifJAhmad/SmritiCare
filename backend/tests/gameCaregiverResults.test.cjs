const assert = require("node:assert/strict");
const { prisma } = require("../dist/config/database.js");
const games = require("../dist/services/game.service.js");

async function main() {
  const saved = {
    userFindUnique: prisma.user.findUnique,
    connectionFindUnique: prisma.caregiverPatient.findUnique,
    gameResultFindMany: prisma.gameResult.findMany,
    cognitiveScoreFindMany: prisma.cognitiveScore.findMany,
  };
  try {
    let queriedPatientGameResults = false;
    let queriedPatientScores = false;
    prisma.user.findUnique = async ({ where }) => where.id === "caregiver-1"
      ? { role: "CAREGIVER" }
      : { id: "patient-1", role: "PATIENT", caregiverAccess: true, gpsSharing: false };
    prisma.caregiverPatient.findUnique = async ({ where }) => where.caregiverId_patientId?.caregiverId === "caregiver-1"
      ? { caregiverId: "caregiver-1", patientId: "patient-1" }
      : null;
    prisma.gameResult.findMany = async args => {
      queriedPatientGameResults = true;
      assert.equal(args.where.userId, "patient-1");
      assert.equal(args.include.game, true);
      return [{ id: "result-1", userId: "patient-1", score: 96, playedAt: new Date(), game: { name: "guess-food" } }];
    };
    prisma.cognitiveScore.findMany = async args => {
      queriedPatientScores = true;
      assert.equal(args.where.userId, "patient-1");
      return [{ id: "score-1", userId: "patient-1", score: 96, recordedAt: new Date() }];
    };

    const results = await games.getPatientGameResultsForCaregiver("caregiver-1", "patient-1");
    const scores = await games.getPatientCognitiveScoresForCaregiver("caregiver-1", "patient-1");
    assert.equal(results[0].score, 96);
    assert.equal(scores[0].score, 96);
    assert.equal(queriedPatientGameResults, true);
    assert.equal(queriedPatientScores, true);
    console.log("PASS caregiver cognitive reads are filtered to the selected connected patient and keep game results separate from cognitive scores");

    prisma.caregiverPatient.findUnique = async () => null;
    queriedPatientGameResults = false;
    await assert.rejects(games.getPatientGameResultsForCaregiver("caregiver-1", "unrelated-patient"), /not connected/);
    assert.equal(queriedPatientGameResults, false, "unrelated patient result rows must not be queried");
    console.log("PASS caregiver cannot retrieve game records for an unrelated patient");
  } finally {
    prisma.user.findUnique = saved.userFindUnique;
    prisma.caregiverPatient.findUnique = saved.connectionFindUnique;
    prisma.gameResult.findMany = saved.gameResultFindMany;
    prisma.cognitiveScore.findMany = saved.cognitiveScoreFindMany;
  }
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
