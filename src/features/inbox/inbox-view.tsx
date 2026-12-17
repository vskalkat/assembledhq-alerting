import { useInbox } from "@/api/inbox/queries/use-inbox";
import { AlertCard } from "./alert-card";

export function InboxView() {
  const inbox = useInbox();

  return (
    <section aria-labelledby="inbox-title" className="mx-auto max-w-[90rem] space-y-4 px-[clamp(1rem,3vw,2rem)] py-6 sm:py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="inbox-title" className="text-3xl font-semibold tracking-tight">Inbox</h1>
        <button
          type="button"
          className="min-h-10 rounded-md border border-divider px-3 text-sm font-semibold text-accent enabled:hover:bg-app-background focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
          disabled={inbox.isFetching}
          onClick={() => void inbox.refetch()}
        >
          {inbox.isFetching ? "Refreshing…" : "Refresh"}
        </button>
      </header>
      {inbox.isPending && (
        <p role="status" className="rounded-xl border border-divider bg-surface px-4 py-8 text-sm text-muted">Loading alerts…</p>
      )}
      {inbox.isError && (
        <p role="alert" className="rounded-xl border border-divider bg-surface px-4 py-6 text-sm">Could not load alerts. Try refreshing.</p>
      )}
      {inbox.isSuccess && inbox.data.length === 0 && (
        <p className="rounded-xl border border-divider bg-surface px-4 py-8 text-sm text-muted">No alerts yet. Alerts appear here when a rule opens an incident.</p>
      )}
      {!!inbox.data?.length && (
        <ul aria-label="Alerts" className="space-y-3">
          {inbox.data.map((alert) => <AlertCard key={alert.id} alert={alert} />)}
        </ul>
      )}
    </section>
  );
}
