import { z } from "zod";
import {
  canCompareEventFields,
  EVENT_OPERATORS,
  getEventFields,
  getEventOperators,
  MAX_EVENT_CONDITION_TEXT_LENGTH,
  MAX_EVENT_CONDITIONS,
} from "@/lib/types/event-conditions";

const eventLogEntrySchema = z.object({
  eventId: z.string(),
  type: z.string(),
  occurredAt: z.iso.datetime({ precision: 6 }),
  queueName: z.string().nullable(),
  agentId: z.string().nullable(),
  payload: z.record(z.string(), z.unknown()),
});

export const eventLogPageSchema = z.object({
  events: z.array(eventLogEntrySchema),
  nextCursor: z.string().nullable(),
});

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

export const eventLogFiltersSchema = z.object({
  start: z.iso.datetime().optional(),
  end: z.iso.datetime().optional(),
  queueIds: z.array(z.uuid()).optional(),
  eventType: z.string().min(1).refine((type) => !type.includes("\0")).optional(),
  conditions: z.array(eventConditionSchema).max(MAX_EVENT_CONDITIONS).optional(),
}).refine(({ start, end }) => !start || !end || Date.parse(start) < Date.parse(end), {
  message: "The end time must be after the start time.",
  path: ["end"],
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

export const eventLogConditionsParamSchema = z.string().transform((value, context): unknown => {
  try {
    return JSON.parse(value);
  } catch {
    context.addIssue({ code: "custom", message: "Invalid event conditions." });
    return z.NEVER;
  }
}).optional();

export type EventConditionType = z.infer<typeof eventConditionSchema>;
export type EventLogEntryType = z.infer<typeof eventLogEntrySchema>;
export type EventLogPageType = z.infer<typeof eventLogPageSchema>;
export type EventLogFiltersType = z.infer<typeof eventLogFiltersSchema>;
