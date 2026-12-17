import type { QueueHistoryType, QueueSlaSnapshotType } from "@/api/queue-health/queue-health-contract";
import { formatClock, formatWait, getSlaStatus } from "./queue-health-format";
import { queueRollupPoints } from "./queue-rollup-points";
import { QueueTrendChart, type ChartPointType, type ChartSeriesType } from "./queue-trend-chart";

const waitColor = "var(--color-chart-wait)";
const volumeColor = "var(--color-chart-volume)";
const forecastDurationMs = 15 * 60_000;

const slaSeries = [
  { key: "longestWaitSec", label: "Longest wait", color: waitColor },
  { key: "slaTargetSec", label: "SLA target", color: "var(--color-chart-target)", dash: "5 4" },
] as const satisfies readonly ChartSeriesType[];

const staffingSeries = [
  { key: "ticketsWaiting", label: "Tickets waiting", color: waitColor },
  { key: "agentsAvailable", label: "Agents available", color: "var(--color-chart-agents)" },
  { key: "volumeLast15m", label: "Volume · previous 15 min", color: volumeColor },
] as const satisfies readonly ChartSeriesType[];

const slaRollupSeries = [
  { ...slaSeries[0], label: "Peak wait" },
  { ...slaSeries[1], label: "SLA target at peak wait" },
];

const staffingRollupSeries = [
  { ...staffingSeries[0], label: "Avg tickets waiting" },
  { ...staffingSeries[1], label: "Avg agents available" },
  { ...staffingSeries[2], label: "Avg volume · previous 15 min" },
];

const forecastSeries = { key: "forecast", label: "Volume forecast", color: volumeColor, dash: "3 4" } as const;
const formatCount = new Intl.NumberFormat("en-US", { maximumFractionDigits: 1 }).format;

function breachWindows(snapshots: QueueSlaSnapshotType[]) {
  const windows = [];
  let start: number | undefined;
  let lastBreach = 0;
  for (const snapshot of snapshots) {
    const time = Date.parse(snapshot.occurredAt);
    const status = getSlaStatus(snapshot);
    if (status === "Breached") {
      start ??= time;
      lastBreach = time;
    } else if (start !== undefined) {
      const end = status === "Within SLA" ? time : lastBreach;
      if (end > start) windows.push({ start, end, color: "var(--color-chart-breach)" });
      start = undefined;
    }
  }
  if (start !== undefined && lastBreach > start) {
    windows.push({ start, end: lastBreach, color: "var(--color-chart-breach)" });
  }
  return windows;
}

function snapshotChartPoints(history: Extract<QueueHistoryType, { kind: "snapshots" }>) {
  return {
    slaPoints: history.sla.snapshots.map(({ occurredAt, ...measurements }) => ({
      time: Date.parse(occurredAt),
      ...measurements,
    })),
    staffingPoints: history.staffing.snapshots.map<ChartPointType>(({ occurredAt, ...measurements }) => ({
      time: Date.parse(occurredAt),
      ...measurements,
    })),
    breaches: breachWindows(history.sla.snapshots),
  };
}

export function QueueHealthCharts({ history }: { history: QueueHistoryType }) {
  const chart = history.kind === "rollups" ? queueRollupPoints(history.buckets) : snapshotChartPoints(history);
  const latest = history.kind === "rollups" ? history.latestSnapshot : history.staffing.snapshots.at(-1);
  const forecastStart = latest ? Date.parse(latest.occurredAt) : undefined;
  const forecast = latest && forecastStart !== undefined && latest.volumeForecastNext15m !== null
    ? { start: forecastStart, end: forecastStart + forecastDurationMs, volume: latest.volumeForecastNext15m }
    : undefined;
  if (forecast && latest) {
    const lastPoint = chart.staffingPoints.at(-1);
    if (lastPoint?.time === forecast.start) lastPoint.forecast = latest.volumeLast15m;
    else chart.staffingPoints.push({ time: forecast.start, forecast: latest.volumeLast15m });
    chart.staffingPoints.push({ time: forecast.end, forecast: forecast.volume, forecastWindowStart: forecast.start });
  }
  const rangeEnd = Date.parse(history.end);
  const domain: [number, number] = [Date.parse(history.start), Math.max(rangeEnd, forecast?.end ?? rangeEnd)];
  const staffing = history.kind === "rollups" ? staffingRollupSeries : staffingSeries;

  return (
    <div className="space-y-4">
      {history.kind === "rollups" && (
        <p className="text-xs text-muted">{history.interval === "hour" ? "Hourly rollups" : "Daily rollups"}</p>
      )}
      <QueueTrendChart
        title="SLA trend"
        points={chart.slaPoints}
        series={history.kind === "rollups" ? slaRollupSeries : slaSeries}
        domain={domain}
        formatValue={formatWait}
        shade={chart.breaches}
        shadeLabel={history.kind === "rollups" ? "Bucket with an SLA breach" : "Observed breach"}
        footer={history.kind === "snapshots" && history.sla.sampled && (
          <p className="mt-3 text-xs text-muted">Dense periods show representative snapshots, prioritizing SLA breaches.</p>
        )}
      />
      <QueueTrendChart
        title="Staffing and demand"
        points={chart.staffingPoints}
        series={forecast ? [...staffing, forecastSeries] : staffing}
        domain={domain}
        formatValue={formatCount}
        shade={forecast ? [{ ...forecast, color: volumeColor }] : undefined}
        footer={
          <>
            {history.kind === "snapshots" && history.staffing.sampled && (
              <p className="mt-3 text-xs text-muted">Dense periods keep highs and lows at their recorded times.</p>
            )}
            {forecast && (
              <p className="mt-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 border-t border-divider pt-3 text-xs text-muted">
                <strong className="font-semibold text-chart-volume">{formatCount(forecast.volume)} tickets expected</strong>
                <span>Next 15 min · {formatClock(forecast.start)}–{formatClock(forecast.end)} UTC</span>
              </p>
            )}
          </>
        }
      />
    </div>
  );
}
