import { useId, useState } from "react";
import type { EventLogEntryType } from "@/api/events/event-log-contract";
import { getEventPresentation } from "./registry";

const dateFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

type PropsType = { event: EventLogEntryType };

export function EventLogRow({ event }: PropsType) {
  const [expanded, setExpanded] = useState(false);
  const detailsId = useId();
  const timestamp = new Date(event.occurredAt);
  const subject =
    event.queueName ?? (event.agentId ? `Agent ${event.agentId}` : "—");
  const { label, summary } = getEventPresentation(event.type, event.payload);

  return (
    <>
      <tr className="border-t border-divider align-top">
        <td className="px-3 py-3 tabular-nums sm:px-4">
          <time dateTime={event.occurredAt}>
            <span className="block font-medium">
              {timeFormatter.format(timestamp)}
            </span>
            <span className="block text-xs text-muted">
              {dateFormatter.format(timestamp)}
            </span>
          </time>
        </td>
        <th scope="row" className="px-3 py-3 text-left font-medium sm:px-4">
          <span className="break-words">{label}</span>
          {summary && (
            <span className="mt-1 block text-xs font-normal text-muted sm:hidden">
              {summary}
            </span>
          )}
        </th>
        <td className="px-3 py-3 break-words sm:px-4">{subject}</td>
        <td className="hidden px-4 py-3 text-muted sm:table-cell">
          {summary ?? "—"}
        </td>
        <td className="px-3 py-3 text-right sm:px-4">
          <button
            type="button"
            aria-label={`Details for ${label}, ${subject}, ${timeFormatter.format(timestamp)} UTC`}
            aria-expanded={expanded}
            aria-controls={expanded ? detailsId : undefined}
            className="rounded px-1 py-0.5 font-medium text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent"
            onClick={() => setExpanded((value) => !value)}
          >
            Details
          </button>
        </td>
      </tr>
      {expanded && (
        <tr id={detailsId} className="border-t border-divider">
          <td colSpan={5} className="bg-app-background px-3 py-4 sm:px-4">
            <div className="mb-2 text-xs font-medium text-muted">
              {event.eventId}
            </div>
            <pre className="font-mono text-xs break-all whitespace-pre-wrap">
              {JSON.stringify(event.payload, null, 2)}
            </pre>
          </td>
        </tr>
      )}
    </>
  );
}
