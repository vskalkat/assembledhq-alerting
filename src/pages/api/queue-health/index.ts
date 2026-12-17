import type { NextApiRequest, NextApiResponse } from "next";
import type { QueueSummaryType } from "@/api/queue-health/queue-health-contract";
import { getDb } from "@/server/db";
import { listQueueSummaries } from "@/server/queue-health/queue-health";

export default async function handler(
  request: NextApiRequest,
  response: NextApiResponse<QueueSummaryType[] | { error: string }>,
) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    response.status(405).json({ error: "Method not allowed." });
    return;
  }

  response.setHeader("Cache-Control", "no-store");
  try {
    response.status(200).json(await listQueueSummaries(getDb()));
  } catch (error) {
    console.error("Failed to load queue summaries.", error);
    response.status(500).json({ error: "Could not load queue summaries." });
  }
}
