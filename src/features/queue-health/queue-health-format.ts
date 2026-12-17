import type { QueueSnapshotType } from "@/api/queue-health/queue-health-contract";

const clock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const clockWithSeconds = new Intl.DateTimeFormat("en-GB", {
  timeZone: "UTC",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

const date = new Intl.DateTimeFormat("en-US", { timeZone: "UTC", month: "short", day: "numeric" });

export function formatClock(timestamp: number) {
  return clock.format(timestamp);
}

export function formatDate(timestamp: number) {
  return date.format(timestamp);
}

export function formatSnapshotTime(timestamp: number, precision: "minute" | "second" = "minute") {
  const time = precision === "second" ? clockWithSeconds.format(timestamp) : formatClock(timestamp);
  return `${formatDate(timestamp)}, ${time} UTC`;
}

export function formatWait(seconds: number) {
  const tenths = Math.round(seconds * 10);
  const minutes = Math.floor(tenths / 600);
  const remainder = (tenths % 600) / 10;
  return minutes === 0 ? `${remainder}s` : remainder ? `${minutes}m ${remainder}s` : `${minutes}m`;
}

export function getSlaStatus(snapshot: Pick<QueueSnapshotType, "longestWaitSec" | "slaTargetSec"> | null) {
  if (!snapshot || snapshot.longestWaitSec === null || snapshot.slaTargetSec === null) return "No data";
  return snapshot.longestWaitSec > snapshot.slaTargetSec ? "Breached" : "Within SLA";
}
