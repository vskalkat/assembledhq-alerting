import { z } from "zod";
import { EVENT_TYPES } from "@/lib/types/events";

const identifier = z.string().min(1);
const feedEventSchema = z.looseObject({
  event_id: identifier,
  type: identifier,
  ts: z.iso.datetime({ offset: true }),
  queue_id: identifier.nullish(),
  queue_ids: z.array(identifier).nullish(),
  agent_id: identifier.nullish(),
});

export type FeedEventType = {
  payload: z.infer<typeof feedEventSchema>;
  queueExternalIds: string[];
};

export function parseFeedEventJson(json: string, location: string): FeedEventType {
  let input: unknown;
  try {
    input = JSON.parse(json);
  } catch (error) {
    throw new Error(`${location}: Invalid JSON.`, { cause: error });
  }

  const result = feedEventSchema.safeParse(input);
  if (!result.success) {
    const details = result.error.issues
      .map(({ path, message }) => `${path.join(".") || "event"}: ${message}`)
      .join(", ");
    throw new Error(`${location}: ${details}`);
  }

  const payload = result.data;
  const queueExternalIds = new Set(payload.queue_ids ?? []);
  if (payload.queue_id) queueExternalIds.add(payload.queue_id);
  if (payload.type === EVENT_TYPES.QUEUE_SNAPSHOT && queueExternalIds.size !== 1) {
    throw new Error(`${location}: A queue snapshot must reference exactly one queue.`);
  }

  return { payload, queueExternalIds: [...queueExternalIds] };
}
