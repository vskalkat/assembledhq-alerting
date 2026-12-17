import {
  canCompareEventFields,
  EVENT_OPERATORS,
  getEventFields,
  getEventOperators,
  MAX_EVENT_CONDITION_TEXT_LENGTH,
  MAX_EVENT_CONDITIONS,
} from "@/lib/types/event-conditions";
import type { EventConditionType } from "@/lib/types/event-match";

const operatorLabels = {
  [EVENT_OPERATORS.EQ]: "Is equal to",
  [EVENT_OPERATORS.NE]: "Is not equal to",
  [EVENT_OPERATORS.GT]: "Is greater than",
  [EVENT_OPERATORS.GTE]: "Is greater than or equal to",
  [EVENT_OPERATORS.LT]: "Is less than",
  [EVENT_OPERATORS.LTE]: "Is less than or equal to",
} satisfies Record<EventConditionType["operator"], string>;

const fieldClass = `
  block min-h-10 w-full min-w-0 rounded-md border border-divider bg-surface px-2.5 py-2
  text-sm text-app-foreground focus-visible:outline-2 focus-visible:outline-accent
  disabled:opacity-50
`;
const buttonClass = `
  min-h-10 rounded-md border border-divider px-3 text-sm font-medium text-accent
  enabled:hover:bg-app-background focus-visible:outline-2 focus-visible:outline-accent
  disabled:opacity-50
`;

export type EventConditionDraftType = {
  id: number;
  field: string;
  operator: EventConditionType["operator"];
  compareTo: EventConditionType["operand"]["kind"];
  input: string;
};

type PropsType = {
  eventType: string;
  drafts: EventConditionDraftType[];
  onAdd: () => void;
  onChange: (draft: EventConditionDraftType) => void;
  onRemove: (id: number) => void;
  submitHint?: string;
};

type RowPropsType = {
  draft: EventConditionDraftType;
  fields: ReturnType<typeof getEventFields>;
  index: number;
  onChange: PropsType["onChange"];
  onRemove: PropsType["onRemove"];
};

function ConditionRow({ draft, fields, index, onChange, onRemove }: RowPropsType) {
  const field = fields.find(({ key }) => key === draft.field);
  const comparableFields = field ? fields.filter((other) => canCompareEventFields(field, other)) : [];
  const operators = field ? getEventOperators(field) : [];

  return (
    <fieldset className="grid items-end gap-2 rounded-md border border-divider p-2 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_auto]">
      <legend className="sr-only">Filter {index + 1}</legend>
      <label className="grid min-w-0 gap-1 text-xs font-medium text-muted">
        Field
        <select
          className={fieldClass}
          required
          value={draft.field}
          onChange={(event) => onChange({
            ...draft,
            field: event.target.value,
            operator: EVENT_OPERATORS.EQ,
            compareTo: "value",
            input: "",
          })}
        >
          <option value="">Choose a field</option>
          {fields.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-xs font-medium text-muted">
        Operator
        <select
          className={fieldClass}
          value={field ? draft.operator : ""}
          disabled={!field}
          onChange={(event) => {
            const operator = operators.find((option) => option === event.target.value);
            if (operator) onChange({ ...draft, operator });
          }}
        >
          {!field && <option value="">Choose an operator</option>}
          {operators.map((operator) => <option key={operator} value={operator}>{operatorLabels[operator]}</option>)}
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-xs font-medium text-muted">
        Compare to
        <select
          className={fieldClass}
          value={draft.compareTo}
          disabled={!field}
          onChange={(event) => onChange({
            ...draft,
            compareTo: event.target.value === "field" ? "field" : "value",
            input: "",
          })}
        >
          <option value="value">Value</option>
          <option value="field" disabled={comparableFields.length === 0}>Another field</option>
        </select>
      </label>
      <label className="grid min-w-0 gap-1 text-xs font-medium text-muted">
        {draft.compareTo === "field" ? "Other field" : "Value"}
        {draft.compareTo === "field" || field?.kind === "boolean" ? (
          <select
            className={fieldClass}
            required
            value={draft.input}
            onChange={(event) => onChange({ ...draft, input: event.target.value })}
          >
            {draft.compareTo === "field" ? (
              <>
                <option value="">Choose a field</option>
                {comparableFields.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
              </>
            ) : (
              <>
                <option value="">Choose a value</option>
                <option value="true">Yes</option>
                <option value="false">No</option>
              </>
            )}
          </select>
        ) : (
          <input
            className={fieldClass}
            disabled={!field}
            maxLength={MAX_EVENT_CONDITION_TEXT_LENGTH}
            placeholder={field?.kind === "string" && field.group === "state" ? "e.g. on_call" : undefined}
            required
            step={field?.kind === "number" ? "any" : undefined}
            type={field?.kind === "number" ? "number" : "text"}
            value={draft.input}
            onChange={(event) => onChange({ ...draft, input: event.target.value })}
          />
        )}
      </label>
      <button type="button" className={buttonClass} aria-label={`Remove filter ${index + 1}`} onClick={() => onRemove(draft.id)}>
        Remove
      </button>
    </fieldset>
  );
}

export function EventConditionBuilder({ eventType, drafts, onAdd, onChange, onRemove, submitHint }: PropsType) {
  const fields = getEventFields(eventType);

  return (
    <div className="mt-3 space-y-2 border-t border-divider pt-3">
      {drafts.map((draft, index) => (
        <ConditionRow key={draft.id} {...{ draft, fields, index, onChange, onRemove }} />
      ))}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={buttonClass} disabled={!fields.length || drafts.length >= MAX_EVENT_CONDITIONS} onClick={onAdd}>
          + Add filter
        </button>
        {!fields.length && <p className="text-xs text-muted">Select an event type to filter by its fields.</p>}
        {drafts.length > 0 && <p className="text-xs text-muted">Events must match all conditions. {submitHint}</p>}
      </div>
    </div>
  );
}
