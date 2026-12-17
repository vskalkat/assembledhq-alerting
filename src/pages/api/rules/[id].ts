import type { NextApiRequest, NextApiResponse } from "next";
import { ruleIdSchema, type RuleType } from "@/api/rules/rule-contract";
import { writeRuleResponse } from "@/server/rules/write-rule-response";

export default async function handler(
  request: NextApiRequest,
  response: NextApiResponse<RuleType | { error: string }>,
) {
  if (request.method !== "PUT") {
    response.setHeader("Allow", "PUT");
    response.status(405).json({ error: "Method not allowed." });
    return;
  }

  const id = ruleIdSchema.safeParse(request.query.id);
  if (!id.success) {
    response.status(400).json({ error: "Invalid rule ID." });
    return;
  }
  response.setHeader("Cache-Control", "no-store");
  await writeRuleResponse(response, request.body, id.data);
}
