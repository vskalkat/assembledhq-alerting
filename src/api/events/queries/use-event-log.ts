import { useInfiniteQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { eventLogPageSchema, type EventLogFiltersType } from "../event-log-contract";

async function getEventPage(filters: EventLogFiltersType, cursor: string, signal: AbortSignal) {
  const params = new URLSearchParams();
  if (filters.start) params.set("start", filters.start);
  if (filters.end) params.set("end", filters.end);
  if (filters.eventType) params.set("eventType", filters.eventType);
  if (filters.conditions?.length) params.set("conditions", JSON.stringify(filters.conditions));
  if (cursor) params.set("cursor", cursor);
  for (const queueId of filters.queueIds ?? []) params.append("queueId", queueId);

  const { data } = await apiClient.get<unknown>("/events", {
    params,
    signal,
  });
  return eventLogPageSchema.parse(data);
}

export function eventLogQueryKey(filters: EventLogFiltersType) {
  return ["events", "log", filters] as const;
}

export function useEventLog(filters: EventLogFiltersType) {
  return useInfiniteQuery({
    queryKey: eventLogQueryKey(filters),
    queryFn: ({ pageParam, signal }) => getEventPage(filters, pageParam, signal),
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    refetchOnWindowFocus: false,
  });
}
