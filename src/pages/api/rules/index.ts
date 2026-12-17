import type { NextApiRequest, NextApiResponse } from "next";
import type { RuleListItemType, RuleType } from "@/api/rules/rule-contract";
import { getDb } from "@/server/db";
import { listRules } from "@/server/rules/rules";
import { writeRuleResponse } from "@/server/rules/write-rule-response";

export default async function handler(
  request: NextApiRequest,
  response: NextApiResponse<RuleType | RuleListItemType[] | { error: string }>,
) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method === "POST") {
    await writeRuleResponse(response, request.body);
    return;
  }
  if (request.method !== "GET") {
    response.setHeader("Allow", "GET, POST");
    response.status(405).json({ error: "Method not allowed." });
    return;
  }

  try {
    response.status(200).json(await listRules(getDb()));
  } catch (error) {
    console.error("Failed to list rules.", error);
    response.status(500).json({ error: "Could not load rules." });
  }
}
