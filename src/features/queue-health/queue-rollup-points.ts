import type { QueueRollupHistoryType } from "@/api/queue-health/queue-health-contract";
import type { ChartPointType } from "./queue-trend-chart";

export function queueRollupPoints(buckets: QueueRollupHistoryType["buckets"]) {
  const slaPoints: ChartPointType[] = [];
  const staffingPoints: ChartPointType[] = [];
  const breaches = [];
  let previousEnd: number | undefined;

  for (const bucket of buckets) {
    const time = Date.parse(bucket.start);
    const bucketEnd = Date.parse(bucket.end);
    if (previousEnd !== undefined && time > previousEnd) {
      // Leave a gap when the queue has no snapshots for an entire bucket.
      slaPoints.push({ time: previousEnd });
      staffingPoints.push({ time: previousEnd });
    }
    slaPoints.push({ time, bucketEnd, longestWaitSec: bucket.peakWaitSec, slaTargetSec: bucket.slaTargetAtPeakSec });
    staffingPoints.push({
      time,
      bucketEnd,
      ticketsWaiting: bucket.averageTicketsWaiting,
      agentsAvailable: bucket.averageAgentsAvailable,
      minAgentsAvailable: bucket.minAgentsAvailable,
      maxAgentsAvailable: bucket.maxAgentsAvailable,
      volumeLast15m: bucket.averageVolumeLast15m,
    });
    if (bucket.breached) breaches.push({ start: time, end: bucketEnd, color: "var(--color-chart-breach)" });
    previousEnd = bucketEnd;
  }

  return { slaPoints, staffingPoints, breaches };
}
