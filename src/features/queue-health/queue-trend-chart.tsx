import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceArea,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { useId, type ReactNode } from "react";
import { formatClock, formatDate, formatSnapshotTime } from "./queue-health-format";

export type ChartPointType = {
  time: number;
  bucketEnd?: number;
  longestWaitSec?: number | null;
  slaTargetSec?: number | null;
  ticketsWaiting?: number | null;
  agentsAvailable?: number | null;
  minAgentsAvailable?: number | null;
  maxAgentsAvailable?: number | null;
  volumeLast15m?: number | null;
  forecast?: number | null;
  forecastWindowStart?: number;
};

export type ChartSeriesType = {
  key: Exclude<keyof ChartPointType, "time">;
  label: string;
  color: string;
  dash?: string;
};

type PropsType = {
  title: string;
  points: ChartPointType[];
  series: readonly ChartSeriesType[];
  domain: [number, number];
  formatValue: (value: number) => string;
  shade?: { start: number; end: number; color: string }[];
  shadeLabel?: string;
  footer?: ReactNode;
};

export function QueueTrendChart({ title, points, series, domain, formatValue, shade = [], shadeLabel, footer }: PropsType) {
  const titleId = useId();
  const duration = domain[1] - domain[0];
  const hasValues = points.some((point) => series.some(({ key }) => point[key] != null));

  function formatAxisTick(time: number) {
    if (duration > 3 * 86_400_000) return formatDate(time);
    if (duration >= 86_400_000) return `${formatDate(time)}, ${formatClock(time)}`;
    return formatClock(time);
  }

  function formatTooltipTime(value: ReactNode) {
    if (typeof value !== "number") return value;
    const point = points.find(({ time }) => time === value);
    if (point?.forecastWindowStart !== undefined) {
      return `${formatSnapshotTime(point.forecastWindowStart, "second")} – ${formatSnapshotTime(value, "second")}`;
    }
    const end = point?.bucketEnd;
    return end === undefined
      ? formatSnapshotTime(value, "second")
      : `${formatSnapshotTime(value)} – ${formatSnapshotTime(end)}`;
  }

  return (
    <section aria-labelledby={titleId} className="min-w-0 rounded-xl border border-divider bg-surface p-4 sm:p-5">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
        <h3 id={titleId} className="text-base font-semibold tracking-tight">{title}</h3>
        <ul aria-label="Chart legend" className="flex flex-wrap gap-x-4 gap-y-1.5 text-xs font-medium text-muted">
          {series.map(({ key, color, dash, label }) => (
            <li key={key} className="flex items-center gap-1.5">
              <span aria-hidden="true" className="w-4 border-t-2"
                style={{ borderColor: color, borderTopStyle: dash ? "dashed" : "solid" }} />
              {label}
            </li>
          ))}
          {shadeLabel && shade[0] && (
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2 w-4 rounded-sm opacity-45" style={{ background: shade[0].color }} />
              {shadeLabel}
            </li>
          )}
        </ul>
      </div>
      {hasValues ? (
        <div className="h-55 w-full min-w-0 sm:h-64">
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <LineChart data={points} margin={{ top: 10, right: 12, bottom: 0, left: 0 }} accessibilityLayer>
              <CartesianGrid vertical={false} stroke="var(--color-divider)" strokeDasharray="3 4" />
              {shade.map(({ start, end, color }) => (
                <ReferenceArea key={`${start}-${end}`} x1={start} x2={end} fill={color} fillOpacity={0.14} strokeOpacity={0} />
              ))}
              <XAxis
                type="number"
                dataKey="time"
                domain={domain}
                allowDataOverflow
                tickFormatter={formatAxisTick}
                tick={{ fill: "var(--color-muted)", fontSize: 11 }}
                tickCount={6}
                minTickGap={22}
                tickMargin={8}
                tickLine={false}
                axisLine={{ stroke: "var(--color-divider)" }}
              />
              <YAxis
                width={58}
                allowDecimals={false}
                tickFormatter={formatValue}
                tick={{ fill: "var(--color-muted)", fontSize: 11 }}
                tickLine={false}
                axisLine={false}
              />
              <Tooltip
                isAnimationActive={false}
                labelFormatter={formatTooltipTime}
                formatter={(value, _name, item) => {
                  if (typeof value !== "number") return value;
                  const point: unknown = item.payload;
                  if (!point || typeof point !== "object") return formatValue(value);
                  if (item.dataKey === "forecast" && !("forecastWindowStart" in point)) {
                    // The dashed line starts at the measured volume.
                    return "volumeLast15m" in point ? null : [formatValue(value), "Volume · previous 15 min"];
                  }
                  if (item.dataKey === "agentsAvailable" &&
                    "minAgentsAvailable" in point && typeof point.minAgentsAvailable === "number" &&
                    "maxAgentsAvailable" in point && typeof point.maxAgentsAvailable === "number") {
                    return `${formatValue(value)} (min ${formatValue(point.minAgentsAvailable)} · max ${formatValue(point.maxAgentsAvailable)})`;
                  }
                  return formatValue(value);
                }}
                contentStyle={{
                  background: "var(--color-surface)",
                  color: "var(--color-app-foreground)",
                  border: "1px solid var(--color-divider)",
                  borderRadius: "0.5rem",
                  fontSize: "0.75rem",
                }}
                labelStyle={{ color: "var(--color-app-foreground)", fontWeight: 600 }}
                cursor={{ stroke: "var(--color-muted)", strokeDasharray: "3 4" }}
              />
              {series.map(({ key, label, color, dash }) => (
                <Line
                  key={key}
                  name={label}
                  dataKey={key}
                  type="linear"
                  stroke={color}
                  strokeWidth={2}
                  strokeDasharray={dash}
                  isAnimationActive={false}
                  dot={points.length <= 35 || key === "forecast" ? { r: 2.5, fill: color, strokeWidth: 0 } : false}
                  activeDot={{ r: 4 }}
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="py-12 text-center text-sm text-muted">No measurements for this chart.</p>
      )}
      {footer}
    </section>
  );
}
