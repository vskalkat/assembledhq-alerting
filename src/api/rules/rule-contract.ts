import { z } from "zod";
import { eventConditionsSchema, eventMatchSchema } from "@/lib/types/event-match";
import { EVENT_TYPES } from "@/lib/types/events";

export const MAX_RULE_NAME_LENGTH = 100;
export const ruleIdSchema = z.uuid();

export const ruleInputSchema = eventMatchSchema.safeExtend({
  name: z.string().trim().min(1, "Enter a rule name.").max(MAX_RULE_NAME_LENGTH)
    .refine((name) => !name.includes("\0"), "Enter a valid rule name."),
  enabled: z.boolean(),
  eventType: z.enum(EVENT_TYPES, { error: "Select an event type." }),
  queueIds: z.array(z.uuid()).transform((ids) => [...new Set(ids)].sort()),
  conditions: eventConditionsSchema,
});

export const ruleSchema = ruleInputSchema.safeExtend({ id: ruleIdSchema });
export const rulesSchema = z.array(ruleSchema);

export type RuleInputType = z.infer<typeof ruleInputSchema>;
export type RuleType = z.infer<typeof ruleSchema>;
