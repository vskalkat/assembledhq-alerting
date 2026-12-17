import { z } from "zod";
import { eventMatchSchema, type EventMatchType } from "@/lib/types/event-match";
import { EVENT_TYPES } from "@/lib/types/events";

const ruleDraftSchema = eventMatchSchema.safeExtend({
  eventType: z.enum(EVENT_TYPES).optional(),
});

export function ruleDraftHref({ eventType, queueIds, conditions }: EventMatchType) {
  return {
    pathname: "/rules",
    query: { draft: JSON.stringify({ eventType, queueIds, conditions }) },
  };
}

export function readRuleDraft(param: string | string[] | undefined) {
  if (typeof param !== "string") return undefined;

  let input: unknown;
  try {
    input = JSON.parse(param);
  } catch {
    return undefined;
  }
  return ruleDraftSchema.safeParse(input).data;
}
