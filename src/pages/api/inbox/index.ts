import type { NextApiRequest, NextApiResponse } from "next";
import type { InboxAlertType } from "@/api/inbox/inbox-contract";
import { getDb } from "@/server/db";
import { listAlerts } from "@/server/inbox/list-alerts";

export default async function handler(
  request: NextApiRequest,
  response: NextApiResponse<InboxAlertType[] | { error: string }>,
) {
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET");
    response.status(405).json({ error: "Method not allowed." });
    return;
  }

  response.setHeader("Cache-Control", "no-store");
  try {
    response.status(200).json(await listAlerts(getDb()));
  } catch (error) {
    console.error("Failed to list inbox alerts.", error);
    response.status(500).json({ error: "Could not load alerts." });
  }
}
