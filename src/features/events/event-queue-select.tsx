import { useQueues } from "@/api/queues/queries/use-queues";

const queueClass = `
  inline-flex min-h-9 items-center gap-1.5 rounded-md border border-divider px-2.5
  text-sm text-app-foreground hover:bg-app-background
`;

type PropsType = {
  selectedIds: string[];
  onChange: (ids: string[]) => void;
};

export function EventQueueSelect({ selectedIds, onChange }: PropsType) {
  const queues = useQueues();

  return (
    <fieldset className="min-w-0">
      <legend className="mb-1.5 text-sm font-medium">Queues</legend>
      <div className="flex max-h-28 min-h-10 flex-wrap items-center gap-1.5 overflow-y-auto py-0.5">
        <button
          type="button"
          aria-pressed={!selectedIds.length}
          className={`${queueClass} font-medium aria-pressed:border-accent aria-pressed:text-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent`}
          onClick={() => onChange([])}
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
              checked={selectedIds.includes(id)}
              onChange={(event) => onChange(event.target.checked
                ? [...selectedIds, id]
                : selectedIds.filter((item) => item !== id))}
              className="accent-accent focus-visible:outline-2 focus-visible:outline-accent"
            />
            {name}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
