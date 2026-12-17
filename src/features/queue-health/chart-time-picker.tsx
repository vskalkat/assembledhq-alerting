import { useState, type FormEvent } from "react";
import { queueHealthWindows, queueHistoryRangeSchema, type QueueHistoryRangeType } from "@/api/queue-health/queue-health-contract";

const fieldClass = `min-h-10 min-w-0 rounded-md border border-divider bg-surface px-2.5 py-2
  text-sm text-app-foreground focus-visible:outline-2 focus-visible:outline-accent`;

export function ChartTimePicker({ range, onChange }: {
  range: QueueHistoryRangeType;
  onChange: (range: QueueHistoryRangeType) => void;
}) {
  const [selection, setSelection] = useState<string>(range.window ?? "custom");
  const [start, setStart] = useState(range.start?.slice(0, 16) ?? "");
  const [end, setEnd] = useState(range.end?.slice(0, 16) ?? "");
  const [error, setError] = useState("");

  function applyCustomRange(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = queueHistoryRangeSchema.safeParse({ start: `${start}:00Z`, end: `${end}:00Z` });
    if (!parsed.success) {
      setError("Choose an end time after the start time.");
      return;
    }
    setError("");
    onChange(parsed.data);
  }

  return (
    <form className="flex flex-wrap items-end gap-2.5" onSubmit={applyCustomRange}>
      <label className="grid gap-1 text-xs font-medium text-muted">
        Chart time range
        <select
          className={fieldClass}
          value={selection}
          onChange={(event) => {
            const value = event.target.value;
            const window = queueHealthWindows.find((option) => option === value);
            setSelection(value);
            setError("");
            if (window) onChange({ window });
          }}
        >
          {queueHealthWindows.map((window) => (
            <option key={window} value={window}>{window === "1h" ? "Last hour" : `Last ${Number.parseInt(window, 10)} hours`}</option>
          ))}
          <option value="custom">Custom range</option>
        </select>
      </label>
      {selection === "custom" && (
        <>
          <label className="grid min-w-0 gap-1 text-xs font-medium text-muted">
            Start (UTC)
            <input className={fieldClass} type="datetime-local" required value={start}
              onChange={(event) => { setStart(event.target.value); setError(""); }} />
          </label>
          <label className="grid min-w-0 gap-1 text-xs font-medium text-muted">
            End (UTC)
            <input className={fieldClass} type="datetime-local" required value={end}
              onChange={(event) => { setEnd(event.target.value); setError(""); }} />
          </label>
          <button type="submit" className="min-h-10 rounded-md bg-brand px-3 text-sm font-semibold text-on-brand hover:opacity-90 focus-visible:outline-2 focus-visible:outline-accent">
            Apply range
          </button>
        </>
      )}
      {error && <p role="alert" className="w-full text-xs text-chart-breach">{error}</p>}
    </form>
  );
}
