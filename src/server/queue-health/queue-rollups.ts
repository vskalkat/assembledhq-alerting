import { asc, eq, sql } from "drizzle-orm";
import type { QueueRollupHistoryType } from "@/api/queue-health/queue-health-contract";
import { eventQueues, events } from "@/server/db/schema";
import {
  numericPayloadField,
  queueSnapshotRange,
  type QueueHealthReaderType,
  type QueueTimestampRangeType,
} from "./queue-snapshot-query";

const utcFormat = "YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"";

function nullableNumber(value: unknown) {
  if (value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

export async function getQueueRollups(
  db: QueueHealthReaderType,
  queueId: string,
  range: QueueTimestampRangeType,
  interval: QueueRollupHistoryType["interval"],
): Promise<QueueRollupHistoryType> {
  const snapshots = db.select({
    bucket: sql`date_trunc(${interval}, ${events.occurredAt}, 'UTC')`.as("bucket"),
    occurredAt: events.occurredAt,
    eventId: events.eventId,
    wait: numericPayloadField("longest_wait_sec").as("wait"),
    target: numericPayloadField("sla_target_sec").as("target"),
    waiting: numericPayloadField("tickets_waiting").as("waiting"),
    agents: numericPayloadField("agents_available").as("agents"),
    volume: numericPayloadField("volume_last_15m").as("volume"),
    forecast: numericPayloadField("volume_forecast_next_15m").as("forecast"),
  }).from(eventQueues)
    .innerJoin(events, eq(events.eventId, eventQueues.eventId))
    .where(queueSnapshotRange(queueId, range))
    .as("scoped_snapshots");

  const newest = sql`${snapshots.occurredAt} desc, ${snapshots.eventId} desc`;
  const ranked = db.select({
    bucket: snapshots.bucket,
    occurredAt: snapshots.occurredAt,
    wait: snapshots.wait,
    target: snapshots.target,
    waiting: snapshots.waiting,
    agents: snapshots.agents,
    volume: snapshots.volume,
    forecast: snapshots.forecast,
    peakRank: sql`row_number() over (partition by ${snapshots.bucket} order by ${snapshots.wait} desc nulls last, ${newest})`.as("peak_rank"),
    latestRank: sql`row_number() over (partition by ${snapshots.bucket} order by ${newest})`.as("latest_rank"),
  }).from(snapshots).as("ranked_snapshots");

  // A breach is checked against the target recorded on each snapshot.
  const rows = await db.select({
    bucketStart: sql<string>`to_char(${ranked.bucket} at time zone 'UTC', ${utcFormat})`,
    metrics: {
      peakWaitSec: sql`max(${ranked.wait})`.mapWith(nullableNumber),
      slaTargetAtPeakSec: sql`max(${ranked.target}) filter (where ${ranked.peakRank} = 1 and ${ranked.wait} is not null)`.mapWith(nullableNumber),
      breached: sql<boolean | null>`bool_or(${ranked.wait} > ${ranked.target})`,
      averageTicketsWaiting: sql`avg(${ranked.waiting})`.mapWith(nullableNumber),
      averageAgentsAvailable: sql`avg(${ranked.agents})`.mapWith(nullableNumber),
      minAgentsAvailable: sql`min(${ranked.agents})`.mapWith(nullableNumber),
      maxAgentsAvailable: sql`max(${ranked.agents})`.mapWith(nullableNumber),
      averageVolumeLast15m: sql`avg(${ranked.volume})`.mapWith(nullableNumber),
    },
    latest: {
      occurredAt: sql<string>`to_char(max(${ranked.occurredAt}) at time zone 'UTC', ${utcFormat})`,
      volumeLast15m: sql`max(${ranked.volume}) filter (where ${ranked.latestRank} = 1)`.mapWith(nullableNumber),
      volumeForecastNext15m: sql`max(${ranked.forecast}) filter (where ${ranked.latestRank} = 1)`.mapWith(nullableNumber),
    },
  }).from(ranked).groupBy(ranked.bucket).orderBy(asc(ranked.bucket));

  const bucketMs = interval === "hour" ? 3_600_000 : 86_400_000;
  const rangeStart = Date.parse(range.start);
  const rangeEnd = Date.parse(range.end);
  return {
    kind: "rollups",
    ...range,
    interval,
    buckets: rows.map(({ bucketStart, metrics }) => {
      const start = Date.parse(bucketStart);
      return {
        ...metrics,
        start: new Date(Math.max(start, rangeStart)).toISOString(),
        end: new Date(Math.min(start + bucketMs, rangeEnd)).toISOString(),
      };
    }),
    latestSnapshot: rows.at(-1)?.latest ?? null,
  };
}
