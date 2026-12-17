import { EVENT_TYPES, type KnownEventType } from "@/lib/types/events";

type EventPayloadType = Record<string, unknown>;

type EventDefinitionType = {
  label: string;
  summarize: (payload: EventPayloadType) => string | null;
};

function formatLabel(value: string) {
  const words = value.replaceAll("_", " ");
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function formatWait(seconds: number) {
  const minutes = Math.floor(seconds / 60);
  const remainingSeconds = seconds % 60;
  return minutes === 0
    ? `${remainingSeconds}s`
    : `${minutes}m ${remainingSeconds}s`;
}

const eventRegistry = new Map<string, EventDefinitionType>(
  Object.entries({
    [EVENT_TYPES.QUEUE_SNAPSHOT]: {
      label: "Queue snapshot",
      summarize: ({ tickets_waiting: waiting, longest_wait_sec: wait }) => {
        if (typeof waiting !== "number" || typeof wait !== "number") return null;
        return `${waiting} waiting · ${formatWait(wait)} oldest wait`;
      },
    },
    [EVENT_TYPES.AGENT_STATE_CHANGE]: {
      label: "Agent state change",
      summarize: ({ previous_state: previous, new_state: next }) => {
        if (typeof next !== "string") return null;
        return typeof previous === "string"
          ? `${formatLabel(previous)} → ${formatLabel(next)}`
          : formatLabel(next);
      },
    },
    [EVENT_TYPES.ADHERENCE_CHECK]: {
      label: "Adherence check",
      summarize: ({ in_violation: inViolation }) => {
        if (typeof inViolation !== "boolean") return null;
        return inViolation ? "Out of adherence" : "In adherence";
      },
    },
  } satisfies Record<KnownEventType, EventDefinitionType>),
);

export function getEventTypeLabel(type: string) {
  return eventRegistry.get(type)?.label ?? formatLabel(type);
}

export function getEventPresentation(type: string, payload: EventPayloadType) {
  return {
    label: getEventTypeLabel(type),
    summary: eventRegistry.get(type)?.summarize(payload) ?? null,
  };
}
