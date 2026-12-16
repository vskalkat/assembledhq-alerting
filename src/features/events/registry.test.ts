import { expect, test } from "vitest";
import { EVENT_TYPES } from "@/lib/types/events";
import { getEventPresentation } from "./registry";

test("uses the label and summary registered for an event type", () => {
  expect(
    getEventPresentation(EVENT_TYPES.QUEUE_SNAPSHOT, {
      tickets_waiting: 18,
      longest_wait_sec: 130,
    }),
  ).toEqual({
    label: "Queue snapshot",
    summary: "18 waiting · 2m 10s oldest wait",
  });
});

test("shows a readable label for an unregistered event type", () => {
  expect(getEventPresentation("ticket_escalated", {})).toEqual({
    label: "Ticket escalated",
    summary: null,
  });
  expect(getEventPresentation("constructor", {})).toEqual({
    label: "Constructor",
    summary: null,
  });
});
