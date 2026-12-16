import { loadEnvConfig } from "@next/env";
import { DrizzleQueryError } from "drizzle-orm";
import { getDb } from "@/server/db";
import { backfillEvents } from "./backfill";

async function main() {
  const [filePath, ...extraArgs] = process.argv.slice(2);
  if (!filePath || extraArgs.length) {
    throw new Error("Usage: npm run db:backfill:events -- <path/to/events.jsonl>");
  }

  loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
  const db = getDb();
  try {
    const { queuesCreated, eventsInserted, eventsRead, duplicatesSkipped } = await backfillEvents(db, filePath);
    console.log(`Read ${eventsRead} events. Inserted ${eventsInserted}. Skipped ${duplicatesSkipped} duplicate IDs. Created ${queuesCreated} queues.`);
  } finally {
    await db.$client.end();
  }
}

main().catch((error: unknown) => {
  // Drizzle's query error includes the raw SQL parameters, which can contain event payloads.
  const cause = error instanceof DrizzleQueryError ? error.cause : error;
  console.error(cause instanceof Error ? cause.message : "Event backfill failed.");
  process.exitCode = 1;
});
