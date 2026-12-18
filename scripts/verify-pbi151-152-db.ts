import { PrismaClient } from "@prisma/client";

const db = new PrismaClient();

async function verifyDatabase(): Promise<void> {
  const [quotationShortlists, sampleRequests, quotationLots, rfqLots] =
    await Promise.all([
      db.quotationShortlist.count(),
      db.sampleRequest.count(),
      db.quotationLot.count(),
      db.rfqLot.count(),
    ]);

  console.log(
    JSON.stringify({
      quotationShortlists,
      sampleRequests,
      quotationLots,
      rfqLots,
    })
  );
}

verifyDatabase()
  .catch((error: unknown) => {
    console.error(
      error instanceof Error ? error.message : "Database verification failed"
    );
    process.exitCode = 1;
  })
  .finally(async () => {
    await db.$disconnect();
  });
