import { z } from "zod";
import {
  canCompareEventFields,
  EVENT_OPERATORS,
  getEventFields,
  getEventOperators,
  MAX_EVENT_CONDITION_TEXT_LENGTH,
  MAX_EVENT_CONDITIONS,
} from "./event-conditions";

const eventConditionSchema = z.strictObject({
  field: z.string(),
  operator: z.enum(EVENT_OPERATORS),
  operand: z.discriminatedUnion("kind", [
    z.strictObject({
      kind: z.literal("value"),
      value: z.union([
        z.number(),
        z.boolean(),
        z.string().min(1).max(MAX_EVENT_CONDITION_TEXT_LENGTH).refine((value) => !value.includes("\0")),
      ]),
    }),
    z.strictObject({ kind: z.literal("field"), field: z.string() }),
  ]),
});

export const eventConditionsSchema = z.array(eventConditionSchema).max(MAX_EVENT_CONDITIONS);

export const eventMatchSchema = z.object({
  queueIds: z.array(z.uuid()).optional(),
  eventType: z.string().min(1).refine((type) => !type.includes("\0")).optional(),
  conditions: eventConditionsSchema.optional(),
}).superRefine(({ conditions, eventType }, context) => {
  const fields = getEventFields(eventType ?? "");

  conditions?.forEach(({ field, operator, operand }, index) => {
    const selectedField = fields.find(({ key }) => key === field);
    if (!selectedField || !getEventOperators(selectedField).includes(operator)) {
      context.addIssue({
        code: "custom",
        path: ["conditions", index],
        message: "Choose a field and operator for the selected event type.",
      });
      return;
    }

    const targetField = operand.kind === "field" ? fields.find(({ key }) => key === operand.field) : undefined;
    const validOperand = operand.kind === "value"
      ? typeof operand.value === selectedField.kind
      : targetField && canCompareEventFields(selectedField, targetField);
    if (!validOperand) {
      context.addIssue({
        code: "custom",
        path: ["conditions", index, "operand"],
        message: "Choose a compatible value or field to compare.",
      });
    }
  });
});

export type EventConditionType = z.infer<typeof eventConditionSchema>;
export type EventMatchType = z.infer<typeof eventMatchSchema>;
