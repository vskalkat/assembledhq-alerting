import { useRef, useState, type FormEvent } from "react";
import {
  eventLogFiltersSchema,
  type EventConditionType,
  type EventLogFiltersType,
} from "@/api/events/event-log-contract";
import { useQueues } from "@/api/queues/queries/use-queues";
import { EVENT_OPERATORS, getEventFields } from "@/lib/types/event-conditions";
import { EVENT_TYPES } from "@/lib/types/events";
import { EventConditionBuilder, type EventConditionDraftType } from "./event-condition-builder";
import { getEventTypeLabel } from "./registry";

const timeRanges = [
  { value: "all", label: "All time", minutes: null },
  { value: "15m", label: "Last 15 minutes", minutes: 15 },
  { value: "1h", label: "Last hour", minutes: 60 },
  { value: "custom", label: "Custom range", minutes: null },
] as const;

const eventTypes = Object.values(EVENT_TYPES);
const fieldClass = `
  block min-h-10 w-full min-w-0 rounded-md border border-divider bg-surface px-2.5 py-2
  text-sm text-app-foreground focus-visible:outline-2 focus-visible:outline-accent
`;
const queueClass = `
  inline-flex min-h-9 items-center gap-1.5 rounded-md border border-divider px-2.5
  text-sm text-app-foreground hover:bg-app-background
`;

type PropsType = { onApply: (filters: EventLogFiltersType) => void };

function toCondition(eventType: string, { field, operator, compareTo, input }: EventConditionDraftType): EventConditionType {
  if (compareTo === "field") return { field, operator, operand: { kind: "field", field: input } };

  const definition = getEventFields(eventType).find(({ key }) => key === field);
  let value: string | number | boolean = input;
  if (definition?.kind === "number" && input !== "") value = Number(input);
  if (definition?.kind === "boolean" && input !== "") value = input === "true";
  return { field, operator, operand: { kind: "value", value } };
}

export function EventLogFilters({ onApply }: PropsType) {
  const queues = useQueues();
  const nextConditionId = useRef(0);
  const [timeRange, setTimeRange] = useState("all");
  const [startInput, setStartInput] = useState("");
  const [endInput, setEndInput] = useState("");
  const [eventType, setEventType] = useState("");
  const [selectedQueueIds, setSelectedQueueIds] = useState<string[]>([]);
  const [drafts, setDrafts] = useState<EventConditionDraftType[]>([]);
  const [filterError, setFilterError] = useState("");

  function toggleQueue(id: string, checked: boolean) {
    setSelectedQueueIds((current) => checked ? [...current, id] : current.filter((item) => item !== id));
  }

  function addCondition() {
    const id = nextConditionId.current++;
    setDrafts((current) => [...current, { id, field: "", operator: EVENT_OPERATORS.EQ, compareTo: "value", input: "" }]);
  }

  function updateCondition(draft: EventConditionDraftType) {
    setDrafts((current) => current.map((item) => item.id === draft.id ? draft : item));
    setFilterError("");
  }

  function removeCondition(id: number) {
    setDrafts((current) => current.filter((draft) => draft.id !== id));
    setFilterError("");
  }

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

    const filters = eventLogFiltersSchema.safeParse({
      ...bounds,
      ...(eventType && { eventType }),
      ...(selectedQueueIds.length > 0 && { queueIds: selectedQueueIds.toSorted() }),
      ...(drafts.length > 0 && { conditions: drafts.map((draft) => toCondition(eventType, draft)) }),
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
        <label className="grid gap-1.5 text-sm font-medium">
          Event type
          <select className={fieldClass} value={eventType} onChange={(event) => {
            setEventType(event.target.value);
            setDrafts([]);
            setFilterError("");
          }}>
            <option value="">All event types</option>
            {eventTypes.map((type) => <option key={type} value={type}>{getEventTypeLabel(type)}</option>)}
          </select>
        </label>
        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-sm font-medium">Queues</legend>
          <div className="flex max-h-28 min-h-10 flex-wrap items-center gap-1.5 overflow-y-auto py-0.5">
            <button
              type="button"
              aria-pressed={!selectedQueueIds.length}
              className={`${queueClass} font-medium aria-pressed:border-accent aria-pressed:text-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent`}
              onClick={() => setSelectedQueueIds([])}
            >
              All queues
            </button>
            {queues.isPending && <span role="status" className="text-xs text-muted">Loading queues…</span>}
            {queues.isError && !queues.data && (
              <button type="button" className="text-xs text-accent underline" onClick={() => void queues.refetch()}>
                Retry loading queues
              </button>
            )}
            {queues.data?.map(({ id, name }) => (
              <label key={id} className={`${queueClass} cursor-pointer`}>
                <input
                  type="checkbox"
                  checked={selectedQueueIds.includes(id)}
                  onChange={(event) => toggleQueue(id, event.target.checked)}
                  className="accent-accent focus-visible:outline-2 focus-visible:outline-accent"
                />
                {name}
              </label>
            ))}
          </div>
        </fieldset>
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
        eventType={eventType}
        drafts={drafts}
        onAdd={addCondition}
        onChange={updateCondition}
        onRemove={removeCondition}
      />
      {filterError && <p role="alert" className="mt-3 text-sm">{filterError}</p>}
    </form>
  );
}
