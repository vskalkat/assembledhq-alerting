import { readFileSync } from "node:fs";
import { loadEnvConfig } from "@next/env";
import { DrizzleQueryError } from "drizzle-orm";
import { getDb } from "@/server/db";
import { parseFeedEventJson } from "@/server/events/feed-event";
import { ingestEvent } from "@/server/events/ingest-event";

async function main() {
  const [source, ...extraArgs] = process.argv.slice(2);
  if (!source || extraArgs.length) {
    throw new Error("Usage: npm run events:ingest -- <event.json or ->");
  }

  const event = parseFeedEventJson(readFileSync(source === "-" ? 0 : source, "utf8"), source === "-" ? "stdin" : source);
  const eventId = event.payload.event_id;
  loadEnvConfig(process.cwd(), process.env.NODE_ENV !== "production");
  const db = getDb();
  try {
    const result = await ingestEvent(db, event);
    if (!result) {
      console.log(`Skipped duplicate event ${eventId}.`);
      return;
    }

    if (result.olderObservation) {
      console.log(`Stored older event ${eventId} in Events.`);
      return;
    }
    console.log(`Ingested ${eventId}. Evaluated ${result.evaluated} rule(s). Opened ${result.opened.length} incident(s). Recovered ${result.recovered} incident(s).`);
  } finally {
    await db.$client.end();
  }
}

main().catch((error: unknown) => {
  const cause = error instanceof DrizzleQueryError ? error.cause : error;
  console.error(cause instanceof Error ? cause.message : "Event ingestion failed.");
  process.exitCode = 1;
});
