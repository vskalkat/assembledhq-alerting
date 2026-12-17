import { EVENT_TYPES } from "@/lib/types/events";
import { getEventTypeLabel } from "./registry";

const eventTypes = Object.values(EVENT_TYPES);

type PropsType = {
  value: string;
  onChange: (value: string) => void;
  allowAll?: boolean;
};

export function EventTypeSelect({ value, onChange, allowAll = false }: PropsType) {
  return (
    <label className="grid gap-1.5 text-sm font-medium">
      Event type
      <select
        className="block min-h-10 w-full min-w-0 rounded-md border border-divider bg-surface px-2.5 py-2 text-sm text-app-foreground focus-visible:outline-2 focus-visible:outline-accent"
        required={!allowAll}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      >
        <option value="">{allowAll ? "All event types" : "Choose an event type"}</option>
        {eventTypes.map((type) => <option key={type} value={type}>{getEventTypeLabel(type)}</option>)}
      </select>
    </label>
  );
}
