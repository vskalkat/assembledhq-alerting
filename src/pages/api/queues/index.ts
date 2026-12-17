import type { NextApiRequest, NextApiResponse } from "next";
import type { QueueListType } from "@/api/queues/queue-list-contract";
import { listQueues } from "@/server/queues/list-queues";

export default async function handler(
  request: NextApiRequest,
  response: NextApiResponse<QueueListType | { error: string }>,
) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    response.status(405).json({ error: "Method not allowed." });
    return;
  }

  response.setHeader("Cache-Control", "no-store");
  try {
    response.status(200).json(await listQueues());
  } catch (error) {
    console.error("Failed to load queues.", error);
    response.status(500).json({ error: "Could not load queues." });
  }
}
