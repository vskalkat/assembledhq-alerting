import { z } from "zod";

export const queueHealthWindows = ["1h", "3h", "6h", "24h"] as const;

const timestamp = z.iso.datetime();
const measurement = z.number().nonnegative().nullable();

const snapshotSchema = z.object({
  occurredAt: timestamp,
  ticketsWaiting: measurement,
  longestWaitSec: measurement,
  slaTargetSec: measurement,
  agentsAvailable: measurement,
  volumeLast15m: measurement,
  volumeForecastNext15m: measurement,
});

export const queueSummarySchema = z.array(z.object({
  id: z.uuid(),
  name: z.string(),
  snapshot: snapshotSchema.nullable(),
}));

const slaSnapshotSchema = snapshotSchema.pick({ occurredAt: true, longestWaitSec: true, slaTargetSec: true });
const staffingSnapshotSchema = snapshotSchema.pick({
  occurredAt: true,
  ticketsWaiting: true,
  agentsAvailable: true,
  volumeLast15m: true,
  volumeForecastNext15m: true,
});

const historyBounds = { start: timestamp, end: timestamp };

const snapshotHistorySchema = z.object({
  kind: z.literal("snapshots"),
  ...historyBounds,
  sla: z.object({ snapshots: z.array(slaSnapshotSchema), sampled: z.boolean() }),
  staffing: z.object({ snapshots: z.array(staffingSnapshotSchema), sampled: z.boolean() }),
});

const rollupBucketSchema = z.object({
  start: timestamp,
  end: timestamp,
  peakWaitSec: measurement,
  slaTargetAtPeakSec: measurement,
  breached: z.boolean().nullable(),
  averageTicketsWaiting: measurement,
  averageAgentsAvailable: measurement,
  minAgentsAvailable: measurement,
  maxAgentsAvailable: measurement,
  averageVolumeLast15m: measurement,
});

const rollupHistorySchema = z.object({
  kind: z.literal("rollups"),
  ...historyBounds,
  interval: z.enum(["hour", "day"]),
  buckets: z.array(rollupBucketSchema),
  latestSnapshot: staffingSnapshotSchema.pick({
    occurredAt: true,
    volumeLast15m: true,
    volumeForecastNext15m: true,
  }).nullable(),
});

export const queueHistorySchema = z.discriminatedUnion("kind", [snapshotHistorySchema, rollupHistorySchema]);

const customRangeSchema = z.object({
  start: timestamp,
  end: timestamp,
  window: z.undefined().optional(),
}).refine(({ start, end }) => Date.parse(start) < Date.parse(end));

export const queueHistoryRangeSchema = z.union([
  z.object({ window: z.enum(queueHealthWindows), start: z.undefined().optional(), end: z.undefined().optional() }),
  customRangeSchema,
]);

export type QueueSnapshotType = z.infer<typeof snapshotSchema>;
export type QueueSlaSnapshotType = z.infer<typeof slaSnapshotSchema>;
export type QueueStaffingSnapshotType = z.infer<typeof staffingSnapshotSchema>;
export type QueueSummaryType = z.infer<typeof queueSummarySchema>[number];
export type QueueHistoryType = z.infer<typeof queueHistorySchema>;
export type QueueHistoryRangeType = z.infer<typeof queueHistoryRangeSchema>;
export type QueueRollupHistoryType = z.infer<typeof rollupHistorySchema>;
