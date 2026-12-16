import { prisma } from "../config/database";

async function main() {
  const result = await prisma.patientLocationHistory.deleteMany({
    where: { recordedAt: { lt: new Date(Date.now() - 30 * 24 * 60 * 60_000) } },
  });
  // Print only the count; no patient or location data is logged.
  console.log(`Expired location history rows removed: ${result.count}`);
}

main().catch(() => {
  console.error("Location history cleanup failed.");
  process.exitCode = 1;
}).finally(async () => prisma.$disconnect());
