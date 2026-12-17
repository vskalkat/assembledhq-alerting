import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import type { EventLogFiltersType } from "@/api/events/event-log-contract";
import { eventLogQueryKey, useEventLog } from "@/api/events/queries/use-event-log";
import { ruleDraftHref } from "@/features/rules/rule-draft-link";
import { EventLogFilters } from "./event-log-filters";
import { EventLogRow } from "./event-log-row";

const buttonClass = `
  min-h-10 rounded-md border border-divider px-3 py-2 text-sm font-semibold text-accent
  enabled:hover:bg-app-background focus-visible:outline-2 focus-visible:outline-accent
  disabled:opacity-60
`;

export function EventLog() {
  const [filters, setFilters] = useState<EventLogFiltersType>({});
  const queryClient = useQueryClient();
  const query = useEventLog(filters);
  const entries = query.data?.pages.flatMap((page) => page.events) ?? [];
  const hasFilters = Boolean(filters.start || filters.end || filters.eventType || filters.queueIds?.length);

  function applyFilters(nextFilters: EventLogFiltersType) {
    // Revisiting an inactive filter starts at its first page.
    queryClient.removeQueries({ queryKey: eventLogQueryKey(nextFilters), exact: true, type: "inactive" });
    setFilters(nextFilters);
  }

  return (
    <section aria-labelledby="events-title" className="mx-auto max-w-[90rem] space-y-4 px-[clamp(1rem,3vw,2rem)] py-6 sm:py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="events-title" className="text-3xl font-semibold tracking-tight">Events</h1>
        <Link
          href={ruleDraftHref(filters)}
          className="inline-flex min-h-10 items-center rounded-md bg-brand px-3 text-sm font-semibold text-on-brand hover:opacity-90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Set alerts for this query
        </Link>
      </header>
      <EventLogFilters onApply={applyFilters} />
      <div className="overflow-hidden rounded-xl border border-divider bg-surface">
        {query.isPending && (
          <p role="status" className="px-4 py-8 text-sm text-muted">Loading events…</p>
        )}
        {query.isError && !query.data && (
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-6">
            <p role="alert" className="text-sm">Could not load events.</p>
            <button type="button" className={buttonClass} onClick={() => void query.refetch()}>
              Try again
            </button>
          </div>
        )}
        {query.data && !entries.length && (
          <p className="px-4 py-8 text-sm text-muted">
            {hasFilters ? "No events match these filters." : "No events yet."}
          </p>
        )}
        {entries.length > 0 && (
          <>
            <div className="overflow-x-auto">
              <table aria-label="Event log" className="w-full text-left text-sm">
                <thead className="bg-app-background text-xs font-semibold text-muted">
                  <tr>
                    <th scope="col" className="px-3 py-3 sm:px-4">Time (UTC)</th>
                    <th scope="col" className="px-3 py-3 sm:px-4">Event type</th>
                    <th scope="col" className="px-3 py-3 sm:px-4">Queue or agent</th>
                    <th scope="col" className="hidden px-4 py-3 sm:table-cell">Observed</th>
                    <th scope="col" className="px-3 py-3 sm:px-4"><span className="sr-only">Details</span></th>
                  </tr>
                </thead>
                <tbody>
                  {entries.map((event) => <EventLogRow key={event.eventId} event={event} />)}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-divider px-3 py-3 sm:px-4">
              <div>
                <p role="status" className="text-sm text-muted">
                  {entries.length} {entries.length === 1 ? "event" : "events"} shown
                </p>
                {query.isFetchNextPageError && (
                  <p role="alert" className="mt-1 text-sm">Could not load older events. Try again.</p>
                )}
              </div>
              {query.hasNextPage && (
                <button
                  type="button"
                  className={buttonClass}
                  disabled={query.isFetching}
                  onClick={() => void query.fetchNextPage()}
                >
                  {query.isFetchingNextPage ? "Loading older events…" : "Load older events"}
                </button>
              )}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
