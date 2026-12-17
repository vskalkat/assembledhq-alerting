import { and, asc, desc, eq, or, sql } from "drizzle-orm";
import type {
  QueueHistoryRangeType,
  QueueHistoryType,
  QueueSlaSnapshotType,
  QueueSnapshotType,
  QueueStaffingSnapshotType,
  QueueSummaryType,
} from "@/api/queue-health/queue-health-contract";
import { EVENT_TYPES } from "@/lib/types/events";
import { eventQueues, events, queues } from "@/server/db/schema";
import { getQueueRollups } from "./queue-rollups";
import { numericPayloadField, queueSnapshotRange, type QueueHealthReaderType } from "./queue-snapshot-query";

const chartPointTarget = 600;
const hourSeconds = 3600;
const daySeconds = 24 * hourSeconds;

const staffingFields = {
  waiting: numericPayloadField("tickets_waiting").as("tickets_waiting"),
  available: numericPayloadField("agents_available").as("agents_available"),
  volume: numericPayloadField("volume_last_15m").as("volume_last_15m"),
};

const staffingPointsPerBucket = 2 + 2 * Object.keys(staffingFields).length;

function readMeasurement(value: unknown) {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 ? value : null;
}

function readSnapshot(occurredAt: string, payload: Record<string, unknown>): QueueSnapshotType {
  return {
    occurredAt: new Date(occurredAt).toISOString(),
    ticketsWaiting: readMeasurement(payload.tickets_waiting),
    longestWaitSec: readMeasurement(payload.longest_wait_sec),
    slaTargetSec: readMeasurement(payload.sla_target_sec),
    agentsAvailable: readMeasurement(payload.agents_available),
    volumeLast15m: readMeasurement(payload.volume_last_15m),
    volumeForecastNext15m: readMeasurement(payload.volume_forecast_next_15m),
  };
}

export async function listQueueSummaries(db: QueueHealthReaderType): Promise<QueueSummaryType[]> {
  const latest = db.select({ occurredAt: events.occurredAt, payload: events.payload })
    .from(eventQueues)
    .innerJoin(events, eq(events.eventId, eventQueues.eventId))
    .where(and(eq(eventQueues.queueId, queues.id), eq(events.type, EVENT_TYPES.QUEUE_SNAPSHOT)))
    .orderBy(desc(events.occurredAt), desc(events.eventId))
    .limit(1)
    .as("latest_snapshot");
  const rows = await db.select({
    id: queues.id,
    name: queues.name,
    occurredAt: latest.occurredAt,
    payload: latest.payload,
  }).from(queues)
    .leftJoinLateral(latest, sql`true`)
    .orderBy(asc(queues.name), asc(queues.id));

  return rows.map(({ id, name, occurredAt, payload }) => ({
    id,
    name,
    snapshot: occurredAt && payload ? readSnapshot(occurredAt, payload) : null,
  }));
}

function resolveRange(range: QueueHistoryRangeType) {
  if (range.window === undefined) return { start: range.start, end: range.end };
  const now = Date.now();
  const hours = Number.parseInt(range.window, 10);
  return { start: new Date(now - hours * 3_600_000).toISOString(), end: new Date(now).toISOString() };
}

export async function getQueueHistory(
  db: QueueHealthReaderType,
  queueId: string,
  range: QueueHistoryRangeType,
): Promise<QueueHistoryType> {
  const { start, end } = resolveRange(range);
  const durationSec = (Date.parse(end) - Date.parse(start)) / 1000;
  if (durationSec > 6 * hourSeconds) {
    const interval = durationSec > 14 * daySeconds ? "day" : "hour";
    return getQueueRollups(db, queueId, { start, end }, interval);
  }

  function timeBucket(maxBuckets: number) {
    const seconds = Math.max(1, Math.ceil(durationSec / maxBuckets));
    return sql`date_bin(make_interval(secs => ${seconds}), ${events.occurredAt}, ${start}::timestamptz)`;
  }

  const wait = numericPayloadField("longest_wait_sec");
  const target = numericPayloadField("sla_target_sec");
  const inRange = db.select({
    occurredAt: events.occurredAt,
    payload: events.payload,
    id: events.eventId,
    slaBucket: timeBucket(chartPointTarget).as("sla_bucket"),
    staffingBucket: timeBucket(Math.floor(chartPointTarget / staffingPointsPerBucket)).as("staffing_bucket"),
    slaExcess: sql`case when ${wait} is not null and ${target} is not null
      then greatest(${wait} - ${target}, 0) end`.as("sla_excess"),
    ...staffingFields,
  }).from(eventQueues)
    .innerJoin(events, eq(events.eventId, eventQueues.eventId))
    .where(queueSnapshotRange(queueId, { start, end })).as("snapshots_in_range");

  const newest = sql`${inRange.occurredAt} desc, ${inRange.id} desc`;
  const oldest = sql`${inRange.occurredAt} asc, ${inRange.id} asc`;
  const staffingOrders = [oldest, newest, ...[inRange.waiting, inRange.available, inRange.volume].flatMap((metric) => [
    sql`${metric} asc nulls last, ${newest}`,
    sql`${metric} desc nulls last, ${newest}`,
  ])];

  // Keep each extremum at its original timestamp, with the bucket edges anchoring the line.
  const staffingRanks = staffingOrders.map((order) =>
    sql`row_number() over (partition by ${inRange.staffingBucket} order by ${order}) = 1`,
  );
  const ranked = db.select({
    occurredAt: inRange.occurredAt,
    payload: inRange.payload,
    id: inRange.id,
    sourceCount: sql<number>`count(*) over ()`.mapWith(Number).as("source_count"),
    keepSla: sql<boolean>`row_number() over (partition by ${inRange.slaBucket} order by
      ${inRange.slaExcess} desc nulls last, ${newest}) = 1 or
      row_number() over (order by ${newest}) = 1`.as("keep_sla"),
    keepStaffing: sql<boolean>`count(*) over () <= ${chartPointTarget} or
      ${sql.join(staffingRanks, sql` or `)}`.as("keep_staffing"),
  }).from(inRange).as("ranked_snapshots");

  const rows = await db.select({
    occurredAt: ranked.occurredAt,
    payload: ranked.payload,
    sourceCount: ranked.sourceCount,
    keepSla: ranked.keepSla,
    keepStaffing: ranked.keepStaffing,
  }).from(ranked).where(or(ranked.keepSla, ranked.keepStaffing))
    .orderBy(asc(ranked.occurredAt), asc(ranked.id));

  const sla = new Map<string, QueueSlaSnapshotType>();
  const staffing = new Map<string, QueueStaffingSnapshotType>();
  for (const { occurredAt, payload, keepSla, keepStaffing } of rows) {
    const { occurredAt: time, longestWaitSec, slaTargetSec, ...counts } = readSnapshot(occurredAt, payload);
    if (keepSla) sla.set(time, { occurredAt: time, longestWaitSec, slaTargetSec });
    if (keepStaffing) staffing.set(time, { occurredAt: time, ...counts });
  }
  const sourceCount = rows[0]?.sourceCount ?? 0;
  return {
    kind: "snapshots",
    start,
    end,
    sla: { snapshots: [...sla.values()], sampled: sla.size < sourceCount },
    staffing: { snapshots: [...staffing.values()], sampled: staffing.size < sourceCount },
  };
}
