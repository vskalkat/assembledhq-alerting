import { useState } from "react";
import { useQueueHistory, useQueueSummaries } from "@/api/queue-health/queries/use-queue-health";
import type { QueueHistoryRangeType } from "@/api/queue-health/queue-health-contract";
import { ChartTimePicker } from "./chart-time-picker";
import { QueueHealthCharts } from "./queue-health-charts";
import { formatSnapshotTime } from "./queue-health-format";
import { QueueSummaryTable } from "./queue-summary-table";

const panelClass = "rounded-xl border border-divider bg-surface px-4 py-7 text-sm text-muted";

export function QueueHealthView() {
  const summaries = useQueueSummaries();
  const [selectedId, setSelectedId] = useState<string>();
  const [range, setRange] = useState<QueueHistoryRangeType>({ window: "3h" });
  const queue = summaries.data?.find(({ id }) => id === selectedId) ?? summaries.data?.[0];
  const history = useQueueHistory(queue?.id, range);
  const isRefreshing = summaries.isFetching || history.isFetching;
  const hasSnapshots = history.data?.kind === "rollups"
    ? history.data.buckets.length > 0
    : !!history.data?.sla.snapshots.length;

  function refresh() {
    void summaries.refetch();
    if (queue) void history.refetch();
  }

  return (
    <section aria-labelledby="queue-health-title" className="mx-auto max-w-[90rem] space-y-5 px-[clamp(1rem,3vw,2rem)] py-6 sm:py-8">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 id="queue-health-title" className="text-3xl font-semibold tracking-tight">Queue Health</h1>
        <button
          type="button"
          className="min-h-10 rounded-md border border-divider px-3 text-sm font-semibold text-accent enabled:hover:bg-surface focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
          disabled={isRefreshing}
          onClick={refresh}
        >
          {isRefreshing ? "Refreshing…" : "Refresh"}
        </button>
      </header>
      {summaries.isPending && <p role="status" className={panelClass}>Loading queues…</p>}
      {summaries.isError && <p role="alert" className={panelClass}>Could not load queue summaries. Try refreshing.</p>}
      {summaries.isSuccess && summaries.data.length === 0 && (
        <p className={panelClass}>No queues yet. Queues appear here when you import or ingest snapshots.</p>
      )}
      {queue && summaries.data && (
        <>
          <QueueSummaryTable queues={summaries.data} selectedId={queue.id} onSelect={setSelectedId} />
          <div className="space-y-3">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 className="text-xl font-semibold tracking-tight">{queue.name}</h2>
                {history.data && (
                  <p className="mt-1 text-xs text-muted">
                    {formatSnapshotTime(Date.parse(history.data.start))} – {formatSnapshotTime(Date.parse(history.data.end))}
                  </p>
                )}
              </div>
              <ChartTimePicker range={range} onChange={setRange} />
            </div>
            {history.isPending && <p role="status" className={panelClass}>Loading snapshots…</p>}
            {history.isError && <p role="alert" className={panelClass}>Could not load snapshots. Try refreshing.</p>}
            {history.isSuccess && !hasSnapshots && (
              <div className={panelClass}>
                <p className="font-medium text-app-foreground">No snapshots in this range</p>
                <p className="mt-1">Choose an older range to view historical snapshots.</p>
              </div>
            )}
            {history.data && hasSnapshots && <QueueHealthCharts history={history.data} />}
          </div>
        </>
      )}
    </section>
  );
}
