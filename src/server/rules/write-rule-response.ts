import type { NextApiResponse } from "next";
import { ruleInputSchema, type RuleType } from "@/api/rules/rule-contract";
import { getDb } from "@/server/db";
import { saveRule, UnknownRuleQueuesError } from "./rules";

export async function writeRuleResponse(
  response: NextApiResponse<RuleType | { error: string }>,
  body: unknown,
  id?: string,
) {
  const input = ruleInputSchema.safeParse(body);
  if (!input.success) {
    response.status(400).json({ error: input.error.issues[0]?.message ?? "Check the rule fields." });
    return;
  }

  try {
    const rule = await saveRule(getDb(), input.data, id);
    if (!rule) {
      response.status(404).json({ error: "Rule not found." });
      return;
    }
    response.status(id ? 200 : 201).json(rule);
  } catch (error) {
    if (error instanceof UnknownRuleQueuesError) {
      response.status(400).json({ error: error.message });
      return;
    }
    console.error("Failed to save the rule.", error);
    response.status(500).json({ error: "Could not save the rule." });
  }
}
