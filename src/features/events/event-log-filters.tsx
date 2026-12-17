import { useState, type FormEvent } from "react";
import { eventLogFiltersSchema, type EventLogFiltersType } from "@/api/events/event-log-contract";
import { EventConditionBuilder } from "./event-condition-builder";
import { EventQueueSelect } from "./event-queue-select";
import { EventTypeSelect } from "./event-type-select";
import { useEventMatchDraft } from "./use-event-match-draft";

const timeRanges = [
  { value: "all", label: "All time", minutes: null },
  { value: "15m", label: "Last 15 minutes", minutes: 15 },
  { value: "1h", label: "Last hour", minutes: 60 },
  { value: "custom", label: "Custom range", minutes: null },
] as const;

const fieldClass = `
  block min-h-10 w-full min-w-0 rounded-md border border-divider bg-surface px-2.5 py-2
  text-sm text-app-foreground focus-visible:outline-2 focus-visible:outline-accent
`;

type PropsType = { onApply: (filters: EventLogFiltersType) => void };

export function EventLogFilters({ onApply }: PropsType) {
  const match = useEventMatchDraft();
  const [timeRange, setTimeRange] = useState("all");
  const [startInput, setStartInput] = useState("");
  const [endInput, setEndInput] = useState("");
  const [filterError, setFilterError] = useState("");

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    let bounds: Pick<EventLogFiltersType, "start" | "end"> = {};
    if (timeRange === "custom") {
      const startTime = Date.parse(`${startInput}Z`);
      const endTime = Date.parse(`${endInput}Z`);
      if (!Number.isFinite(startTime) || !Number.isFinite(endTime) || startTime >= endTime) {
        setFilterError("Choose an end time after the start time.");
        return;
      }
      bounds = { start: new Date(startTime).toISOString(), end: new Date(endTime).toISOString() };
    } else {
      const minutes = timeRanges.find(({ value }) => value === timeRange)?.minutes;
      if (minutes) {
        const endTime = Date.now();
        bounds = {
          start: new Date(endTime - minutes * 60_000).toISOString(),
          end: new Date(endTime).toISOString(),
        };
      }
    }

    const { eventType, queueIds, conditions } = match.getMatch();
    const filters = eventLogFiltersSchema.safeParse({
      ...bounds,
      ...(eventType && { eventType }),
      ...(queueIds.length > 0 && { queueIds }),
      ...(conditions.length > 0 && { conditions }),
    });
    if (!filters.success) {
      setFilterError(filters.error.issues[0]?.message ?? "Check the filter values.");
      return;
    }
    setFilterError("");
    onApply(filters.data);
  }

  return (
    <form
      aria-label="Event filters"
      className="rounded-xl border border-divider bg-surface p-3 sm:p-4"
      onSubmit={applyFilters}
    >
      <div className="grid items-start gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,2fr)_auto]">
        <label className="grid gap-1.5 text-sm font-medium">
          Time range
          <select
            className={fieldClass}
            value={timeRange}
            onChange={(event) => {
              setTimeRange(event.target.value);
              setFilterError("");
            }}
          >
            {timeRanges.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <EventTypeSelect
          allowAll
          value={match.eventType}
          onChange={(eventType) => {
            match.changeEventType(eventType);
            setFilterError("");
          }}
        />
        <EventQueueSelect selectedIds={match.queueIds} onChange={match.setQueueIds} />
        <button
          type="submit"
          className="min-h-10 rounded-md bg-brand px-3 py-2 text-sm font-semibold text-on-brand hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent lg:mt-6.5"
        >
          Apply filters
        </button>
      </div>
      {timeRange === "custom" && (
        <div className="mt-3 grid max-w-2xl gap-3 sm:grid-cols-2">
          <label className="grid gap-1.5 text-sm font-medium">
            Start (UTC)
            <input
              className={fieldClass}
              type="datetime-local"
              required
              value={startInput}
              onChange={(event) => {
                setStartInput(event.target.value);
                setFilterError("");
              }}
            />
          </label>
          <label className="grid gap-1.5 text-sm font-medium">
            End before (UTC)
            <input
              className={fieldClass}
              type="datetime-local"
              required
              value={endInput}
              onChange={(event) => {
                setEndInput(event.target.value);
                setFilterError("");
              }}
            />
          </label>
        </div>
      )}
      <EventConditionBuilder
        eventType={match.eventType}
        drafts={match.drafts}
        onAdd={match.addCondition}
        onChange={(draft) => {
          match.updateCondition(draft);
          setFilterError("");
        }}
        onRemove={(id) => {
          match.removeCondition(id);
          setFilterError("");
        }}
        submitHint="Click Apply filters to update the log."
      />
      {filterError && <p role="alert" className="mt-3 text-sm">{filterError}</p>}
    </form>
  );
}
