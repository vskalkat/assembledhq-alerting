import type { InboxAlertType } from "@/api/inbox/inbox-contract";
import { getEventPresentation } from "@/features/events/registry";
import { EVENT_TYPES } from "@/lib/types/events";

const dateTimeFormatter = new Intl.DateTimeFormat("en-US", {
  timeZone: "UTC",
  month: "short",
  day: "numeric",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

function formatTimestamp(value: string) {
  return `${dateTimeFormatter.format(new Date(value))} UTC`;
}

export function AlertCard({ alert }: { alert: InboxAlertType }) {
  const { label, summary } = getEventPresentation(alert.eventType, alert.payload);
  const target = alert.payload.sla_target_sec;
  const status = alert.closedAt ? alert.closedEventId ? "Recovered" : "Rule changed" : "Open";

  return (
    <li className="rounded-xl border border-divider bg-surface px-4 py-4 sm:px-5">
      <article className="space-y-3">
        <header className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="min-w-0 text-base font-semibold break-words">{alert.title}</h2>
          <span className={`rounded-full border border-divider px-2.5 py-0.5 text-xs font-medium ${alert.closedAt ? "text-muted" : "border-accent text-accent"}`}>
            {status}
          </span>
        </header>
        <p className="text-sm text-app-foreground">
          {summary ?? label}
          {alert.eventType === EVENT_TYPES.QUEUE_SNAPSHOT && typeof target === "number" && ` · ${target}s SLA target`}
        </p>
        <dl className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-muted">
          <div>
            <dt className="mb-0.5 font-medium">Opened</dt>
            <dd><time dateTime={alert.openedAt}>{formatTimestamp(alert.openedAt)}</time></dd>
          </div>
          {alert.closedAt && (
            <div>
              <dt className="mb-0.5 font-medium">{alert.closedEventId ? "Recovered" : "Closed"}</dt>
              <dd><time dateTime={alert.closedAt}>{formatTimestamp(alert.closedAt)}</time></dd>
            </div>
          )}
        </dl>
        <details className="text-sm">
          <summary className="w-fit cursor-pointer rounded text-accent focus-visible:outline-2 focus-visible:outline-accent">
            Trigger event
          </summary>
          <div className="mt-2 rounded-md bg-app-background p-3 text-xs">
            <p className="mb-2 break-all text-muted">{alert.eventId}</p>
            <pre className="whitespace-pre-wrap wrap-anywhere">{JSON.stringify(alert.payload, null, 2)}</pre>
          </div>
        </details>
      </article>
    </li>
  );
}
