import { z } from "zod";

const inboxAlertSchema = z.object({
  id: z.uuid(),
  title: z.string(),
  eventId: z.string(),
  eventType: z.string(),
  openedAt: z.iso.datetime(),
  closedAt: z.iso.datetime().nullable(),
  closedEventId: z.string().nullable(),
  payload: z.record(z.string(), z.unknown()),
});

export const inboxSchema = z.array(inboxAlertSchema);
export type InboxAlertType = z.infer<typeof inboxAlertSchema>;
