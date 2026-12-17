import { useRouter } from "next/router";
import { useState } from "react";
import { useQueues } from "@/api/queues/queries/use-queues";
import { useRules } from "@/api/rules/queries/use-rules";
import type { RuleType } from "@/api/rules/rule-contract";
import { getEventTypeLabel } from "@/features/events/registry";
import { readRuleDraft } from "./rule-draft-link";
import { RuleForm } from "./rule-form";

const buttonClass = `
  min-h-10 rounded-md border border-divider px-3 text-sm font-semibold text-accent
  hover:bg-app-background focus-visible:outline-2 focus-visible:outline-accent
`;

export function RulesView() {
  const router = useRouter();
  const rules = useRules();
  const queues = useQueues();
  const [editor, setEditor] = useState<{ rule?: RuleType } | null>(null);
  const [status, setStatus] = useState("");
  const draftParam = router.query.draft;
  const draft = readRuleDraft(draftParam);
  const isEditorOpen = Boolean(editor || draft);
  const rule = editor?.rule;
  const queueNames = new Map(queues.data?.map(({ id, name }) => [id, name]));

  function openEditor(rule?: RuleType) {
    setStatus("");
    setEditor({ rule });
  }

  function closeEditor() {
    setEditor(null);
    if (draftParam !== undefined) void router.replace("/rules", undefined, { shallow: true });
  }

  return (
    <section aria-labelledby="rules-title" className="mx-auto max-w-[90rem] space-y-4 px-[clamp(1rem,3vw,2rem)] py-6 sm:py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="rules-title" className="text-3xl font-semibold tracking-tight">Rules</h1>
        {!isEditorOpen && (
          <button
            type="button"
            className="min-h-10 rounded-md bg-brand px-3 text-sm font-semibold text-on-brand hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
            onClick={() => openEditor()}
          >
            New rule
          </button>
        )}
      </header>
      {status && <p role="status" className="text-sm text-accent">{status}</p>}
      {draftParam !== undefined && !isEditorOpen && (
        <p role="alert" className="text-sm text-muted">Could not load the rule draft. Return to Events and try again.</p>
      )}
      {isEditorOpen ? (
        <RuleForm
          key={rule?.id ?? (typeof draftParam === "string" ? draftParam : "new")}
          rule={rule}
          draft={draft}
          onCancel={closeEditor}
          onSaved={() => {
            setStatus(rule ? "Rule updated." : "Rule created.");
            closeEditor();
          }}
        />
      ) : (
        <div className="overflow-hidden rounded-xl border border-divider bg-surface">
          {rules.isPending && <p role="status" className="px-4 py-8 text-sm text-muted">Loading rules…</p>}
          {rules.isError && (
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-6">
              <p role="alert" className="text-sm">Could not load rules.</p>
              <button type="button" className={buttonClass} onClick={() => void rules.refetch()}>Try again</button>
            </div>
          )}
          {rules.isSuccess && rules.data.length === 0 && (
            <p className="px-4 py-8 text-sm text-muted">No rules yet. Create a rule to define which events should alert you.</p>
          )}
          {Boolean(rules.data?.length) && (
            <div className="overflow-x-auto">
              <table aria-label="Saved rules" className="w-full min-w-[42rem] text-left text-sm">
                <thead className="bg-app-background text-xs font-semibold text-muted">
                  <tr>
                    <th scope="col" className="px-4 py-3">Rule</th>
                    <th scope="col" className="px-4 py-3">Event type</th>
                    <th scope="col" className="px-4 py-3">Queues</th>
                    <th scope="col" className="px-4 py-3">Status</th>
                    <th scope="col" className="whitespace-nowrap px-4 py-3 text-right">Incidents triggered</th>
                    <th scope="col" className="px-4 py-3"><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {rules.data?.map((rule) => {
                    const queueLabel = rule.queueIds.length === 0
                      ? "All queues"
                      : queues.data
                        ? rule.queueIds.map((id) => queueNames.get(id) ?? "Unknown queue").sort().join(", ")
                        : `${rule.queueIds.length} ${rule.queueIds.length === 1 ? "queue" : "queues"}`;

                    return (
                      <tr key={rule.id} className="border-t border-divider">
                        <th scope="row" className="px-4 py-3 font-semibold">
                          <span className="block break-words">{rule.name}</span>
                          <span className="text-xs font-normal text-muted">
                            {rule.conditions.length
                              ? `${rule.conditions.length} ${rule.conditions.length === 1 ? "condition" : "conditions"}`
                              : "Any event of this type"}
                          </span>
                        </th>
                        <td className="px-4 py-3">{getEventTypeLabel(rule.eventType)}</td>
                        <td className="px-4 py-3">{queueLabel}</td>
                        <td className={`px-4 py-3 ${rule.enabled ? "text-accent" : "text-muted"}`}>
                          {rule.enabled ? "Enabled" : "Disabled"}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{rule.incidentCount}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            className={buttonClass}
                            aria-label={`Edit ${rule.name}`}
                            onClick={() => openEditor(rule)}
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
