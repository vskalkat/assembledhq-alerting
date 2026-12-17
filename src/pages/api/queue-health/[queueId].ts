import type { NextApiRequest, NextApiResponse } from "next";
import { z } from "zod";
import { queueHistoryRangeSchema, type QueueHistoryType } from "@/api/queue-health/queue-health-contract";
import { getDb } from "@/server/db";
import { getQueueHistory } from "@/server/queue-health/queue-health";

const historyRequestSchema = z.object({ queueId: z.uuid(), range: queueHistoryRangeSchema });

export default async function handler(
  request: NextApiRequest,
  response: NextApiResponse<QueueHistoryType | { error: string }>,
) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    response.status(405).json({ error: "Method not allowed." });
    return;
  }

  const { queueId, window, start, end } = request.query;
  const parsed = historyRequestSchema.safeParse({ queueId, range: { window, start, end } });
  if (!parsed.success) {
    response.status(400).json({ error: "Choose a valid queue and time range." });
    return;
  }

  response.setHeader("Cache-Control", "no-store");
  try {
    response.status(200).json(await getQueueHistory(getDb(), parsed.data.queueId, parsed.data.range));
  } catch (error) {
    console.error("Failed to load queue history.", error);
    response.status(500).json({ error: "Could not load queue history." });
  }
}
