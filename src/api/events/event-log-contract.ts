import { z } from "zod";
import { eventMatchSchema } from "@/lib/types/event-match";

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

export const eventLogFiltersSchema = eventMatchSchema.safeExtend({
  start: z.iso.datetime().optional(),
  end: z.iso.datetime().optional(),
}).refine(({ start, end }) => !start || !end || Date.parse(start) < Date.parse(end), {
  message: "The end time must be after the start time.",
  path: ["end"],
});

export const eventLogConditionsParamSchema = z.string().transform((value, context): unknown => {
  try {
    return JSON.parse(value);
  } catch {
    context.addIssue({ code: "custom", message: "Invalid event conditions." });
    return z.NEVER;
  }
}).optional();

export type EventLogEntryType = z.infer<typeof eventLogEntrySchema>;
export type EventLogPageType = z.infer<typeof eventLogPageSchema>;
export type EventLogFiltersType = z.infer<typeof eventLogFiltersSchema>;
