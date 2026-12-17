import { isAxiosError } from "axios";
import { useState, type FormEvent } from "react";
import { useSaveRule } from "@/api/rules/mutations/use-save-rule";
import { MAX_RULE_NAME_LENGTH, ruleInputSchema, type RuleType } from "@/api/rules/rule-contract";
import { EventConditionBuilder } from "@/features/events/event-condition-builder";
import { EventQueueSelect } from "@/features/events/event-queue-select";
import { EventTypeSelect } from "@/features/events/event-type-select";
import { useEventMatchDraft } from "@/features/events/use-event-match-draft";
import type { EventMatchType } from "@/lib/types/event-match";

type PropsType = {
  rule?: RuleType;
  draft?: EventMatchType;
  onCancel: () => void;
  onSaved: (rule: RuleType) => void;
};

export function RuleForm({ rule, draft, onCancel, onSaved }: PropsType) {
  const match = useEventMatchDraft(rule ?? draft);
  const [name, setName] = useState(rule?.name ?? "");
  const [enabled, setEnabled] = useState(rule?.enabled ?? true);
  const [validationError, setValidationError] = useState("");
  const mutation = useSaveRule(rule?.id);
  const serverMessage = isAxiosError<{ error?: unknown }>(mutation.error)
    ? mutation.error.response?.data?.error
    : undefined;
  const error = validationError || (mutation.isError
    ? typeof serverMessage === "string" ? serverMessage : "Could not save the rule. Try again."
    : "");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (mutation.isPending) return;

    const input = ruleInputSchema.safeParse({ name, enabled, ...match.getMatch() });
    if (!input.success) {
      setValidationError(input.error.issues[0]?.message ?? "Check the rule fields.");
      return;
    }

    setValidationError("");
    mutation.mutate(input.data, { onSuccess: onSaved });
  }

  return (
    <form
      aria-labelledby="rule-form-title"
      className="rounded-xl border border-divider bg-surface p-4 sm:p-5"
      onSubmit={submit}
    >
      <h2 id="rule-form-title" className="mb-4 text-xl font-semibold">{rule ? "Edit rule" : "New rule"}</h2>
      <fieldset disabled={mutation.isPending} className="min-w-0 space-y-4">
        <legend className="sr-only">Rule settings</legend>
        <div className="grid items-start gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_minmax(0,1.4fr)]">
          <label className="grid min-w-0 gap-1.5 text-sm font-medium">
            Rule name
            <input
              className="block min-h-10 w-full rounded-md border border-divider bg-surface px-2.5 py-2 text-sm focus-visible:outline-2 focus-visible:outline-accent"
              maxLength={MAX_RULE_NAME_LENGTH}
              onChange={(event) => {
                setName(event.target.value);
                setValidationError("");
              }}
              required
              value={name}
            />
          </label>
          <EventTypeSelect value={match.eventType} onChange={match.changeEventType} />
          <EventQueueSelect selectedIds={match.queueIds} onChange={match.setQueueIds} />
        </div>
        <EventConditionBuilder
          eventType={match.eventType}
          drafts={match.drafts}
          onAdd={match.addCondition}
          onChange={match.updateCondition}
          onRemove={match.removeCondition}
        />
        <label className="inline-flex min-h-9 cursor-pointer items-center gap-2 text-sm font-medium">
          <input
            type="checkbox"
            className="accent-accent focus-visible:outline-2 focus-visible:outline-accent"
            checked={enabled}
            onChange={(event) => setEnabled(event.target.checked)}
          />
          Enabled
        </label>
      </fieldset>
      {error && <p role="alert" className="mt-3 text-sm">{error}</p>}
      <div className="mt-4 flex flex-wrap justify-end gap-2 border-t border-divider pt-4">
        <button
          type="button"
          className="min-h-10 rounded-md border border-divider px-3 text-sm font-semibold text-accent enabled:hover:bg-app-background focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50"
          disabled={mutation.isPending}
          onClick={onCancel}
        >
          Cancel
        </button>
        <button
          type="submit"
          className="min-h-10 rounded-md bg-brand px-3 text-sm font-semibold text-on-brand enabled:hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-50"
          disabled={mutation.isPending}
        >
          {mutation.isPending ? "Saving…" : "Save rule"}
        </button>
      </div>
    </form>
  );
}
