import type { NextApiRequest, NextApiResponse } from "next";
import type { EventLogPageType } from "@/api/events/event-log-contract";
import { getDb } from "@/server/db";
import { decodeEventCursor, listEventPage } from "@/server/events/event-log";

export default async function handler(
  request: NextApiRequest,
  response: NextApiResponse<EventLogPageType | { error: string }>,
) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    response.status(405).json({ error: "Method not allowed." });
    return;
  }

  const token = request.query.cursor;
  const cursor = typeof token === "string" ? decodeEventCursor(token) : null;
  if (token !== undefined && !cursor) {
    response.status(400).json({ error: "Invalid event cursor." });
    return;
  }

  response.setHeader("Cache-Control", "no-store");
  try {
    response.status(200).json(await listEventPage(getDb(), cursor ?? undefined));
  } catch (error) {
    console.error("Failed to load the event log.", error);
    response.status(500).json({ error: "Could not load events." });
  }
}
