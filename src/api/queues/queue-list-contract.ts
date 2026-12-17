import { z } from "zod";

export const queueListSchema = z.array(z.object({
  id: z.uuid(),
  name: z.string(),
}));

export type QueueListType = z.infer<typeof queueListSchema>;
