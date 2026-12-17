import { skipToken, useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { queueHistorySchema, queueSummarySchema, type QueueHistoryRangeType } from "../queue-health-contract";

const refreshIntervalMs = 30_000;

export function useQueueSummaries() {
  return useQuery({
    queryKey: ["queue-health", "summaries"],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<unknown>("/queue-health", { signal });
      return queueSummarySchema.parse(data);
    },
    refetchInterval: refreshIntervalMs,
  });
}

export function useQueueHistory(queueId: string | undefined, range: QueueHistoryRangeType) {
  return useQuery({
    queryKey: ["queue-health", "history", queueId, range],
    queryFn: queueId
      ? async ({ signal }) => {
        const { data } = await apiClient.get<unknown>(`/queue-health/${queueId}`, { params: range, signal });
        return queueHistorySchema.parse(data);
      }
      : skipToken,
    refetchInterval: range.window ? refreshIntervalMs : false,
  });
}
