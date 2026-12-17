import { expect, test } from "vitest";
import type { EventLogFiltersType } from "@/api/events/event-log-contract";
import { EVENT_OPERATORS } from "@/lib/types/event-conditions";
import { EVENT_TYPES } from "@/lib/types/events";
import { readRuleDraft, ruleDraftHref } from "./rule-draft-link";

test("carries the event match into a rule draft without the log's time range", () => {
  const match = {
    eventType: EVENT_TYPES.QUEUE_SNAPSHOT,
    queueIds: ["c5cd3420-a45c-4570-9d63-d382952fe4df"],
    conditions: [{
      field: "longest_wait_sec",
      operator: EVENT_OPERATORS.GT,
      operand: { kind: "field", field: "sla_target_sec" },
    }],
  } satisfies EventLogFiltersType;
  const filters: EventLogFiltersType = {
    ...match,
    start: "2026-05-26T09:00:00.000Z",
    end: "2026-05-26T10:00:00.000Z",
  };
  const { pathname, query } = ruleDraftHref(filters);
  expect(pathname).toBe("/rules");
  expect(JSON.parse(query.draft)).toEqual(match);
  expect(readRuleDraft(query.draft)).toEqual(match);
});

test("rejects draft links containing invalid event matching conditions", () => {
  const invalidDraft = JSON.stringify({
    eventType: EVENT_TYPES.ADHERENCE_CHECK,
    conditions: [{
      field: "tickets_waiting",
      operator: EVENT_OPERATORS.GT,
      operand: { kind: "value", value: 20 },
    }],
  });
  expect(readRuleDraft(invalidDraft)).toBeUndefined();
  expect(readRuleDraft("{")).toBeUndefined();
  expect(readRuleDraft([invalidDraft, "{}"])).toBeUndefined();
});
