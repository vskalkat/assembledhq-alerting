import { useRef, useState } from "react";
import { EVENT_OPERATORS, getEventFields } from "@/lib/types/event-conditions";
import type { EventConditionType } from "@/lib/types/event-match";
import type { EventConditionDraftType } from "./event-condition-builder";

type InitialMatchType = {
  eventType: string;
  queueIds: string[];
  conditions: EventConditionType[];
};

function toCondition(eventType: string, { field, operator, compareTo, input }: EventConditionDraftType): EventConditionType {
  if (compareTo === "field") return { field, operator, operand: { kind: "field", field: input } };

  const definition = getEventFields(eventType).find(({ key }) => key === field);
  let value: string | number | boolean = input;
  if (definition?.kind === "number" && input !== "") value = Number(input);
  if (definition?.kind === "boolean" && input !== "") value = input === "true";
  return { field, operator, operand: { kind: "value", value } };
}

export function useEventMatchDraft(initial?: InitialMatchType) {
  const [eventType, setEventType] = useState(initial?.eventType ?? "");
  const [queueIds, setQueueIds] = useState(initial?.queueIds ?? []);
  const [drafts, setDrafts] = useState<EventConditionDraftType[]>(() =>
    initial?.conditions.map(({ field, operator, operand }, id) => ({
      id,
      field,
      operator,
      compareTo: operand.kind,
      input: operand.kind === "field" ? operand.field : String(operand.value),
    })) ?? [],
  );
  const nextId = useRef(initial?.conditions.length ?? 0);

  function changeEventType(value: string) {
    setEventType(value);
    setDrafts([]);
  }

  function addCondition() {
    const id = nextId.current++;
    setDrafts((current) => [...current, { id, field: "", operator: EVENT_OPERATORS.EQ, compareTo: "value", input: "" }]);
  }

  function updateCondition(draft: EventConditionDraftType) {
    setDrafts((current) => current.map((item) => item.id === draft.id ? draft : item));
  }

  function removeCondition(id: number) {
    setDrafts((current) => current.filter((draft) => draft.id !== id));
  }

  function getMatch() {
    return { eventType, queueIds: queueIds.toSorted(), conditions: drafts.map((draft) => toCondition(eventType, draft)) };
  }

  return { eventType, changeEventType, queueIds, setQueueIds, drafts, addCondition, updateCondition, removeCondition, getMatch };
}
