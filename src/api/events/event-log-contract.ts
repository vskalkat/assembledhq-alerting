import { z } from "zod";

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

export type EventLogEntryType = z.infer<typeof eventLogEntrySchema>;
export type EventLogPageType = z.infer<typeof eventLogPageSchema>;
