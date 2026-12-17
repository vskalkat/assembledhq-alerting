import type { QueueSummaryType } from "@/api/queue-health/queue-health-contract";
import { formatSnapshotTime, formatWait, getSlaStatus } from "./queue-health-format";

const statusClasses = {
  "Within SLA": "bg-accent/10 text-accent",
  Breached: "bg-chart-breach/12 text-chart-breach",
  "No data": "bg-app-background text-muted",
};

type PropsType = {
  queues: QueueSummaryType[];
  selectedId?: string;
  onSelect: (id: string) => void;
};

export function QueueSummaryTable({ queues, selectedId, onSelect }: PropsType) {
  return (
    <div className="overflow-x-auto rounded-xl border border-divider bg-surface">
      <table aria-label="Latest queue snapshots" className="w-full min-w-[41rem] text-left text-sm">
        <thead className="bg-app-background text-xs font-semibold text-muted">
          <tr>
            {["Queue", "SLA status", "Tickets waiting", "Longest wait", "SLA target", "Last snapshot"].map((label) => (
              <th key={label} scope="col" className="px-4 py-3">{label}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {queues.map(({ id, name, snapshot }) => {
            const selected = id === selectedId;
            const status = getSlaStatus(snapshot);
            return (
              <tr
                key={id}
                className={`relative border-t border-divider hover:bg-accent/5 ${selected ? "bg-accent/8" : ""}`}
              >
                <th scope="row" className="px-4 py-3 font-semibold">
                  <button
                    type="button"
                    className={`text-left after:absolute after:inset-0 focus-visible:outline-0 focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-accent ${selected ? "text-accent" : ""}`}
                    onClick={() => onSelect(id)}
                    aria-pressed={selected}
                  >
                    {name}
                  </button>
                </th>
                <td className="whitespace-nowrap px-4 py-3">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${statusClasses[status]}`}>{status}</span>
                </td>
                <td className="px-4 py-3 tabular-nums">{snapshot?.ticketsWaiting ?? "—"}</td>
                <td className="px-4 py-3 tabular-nums">
                  {snapshot?.longestWaitSec != null ? formatWait(snapshot.longestWaitSec) : "—"}
                </td>
                <td className="px-4 py-3 tabular-nums">
                  {snapshot?.slaTargetSec != null ? formatWait(snapshot.slaTargetSec) : "—"}
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-xs text-muted">
                  {snapshot
                    ? <time dateTime={snapshot.occurredAt}>{formatSnapshotTime(Date.parse(snapshot.occurredAt))}</time>
                    : "—"}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
