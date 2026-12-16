import { useInfiniteQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { eventLogPageSchema } from "../event-log-contract";

async function getEventPage(cursor: string, signal: AbortSignal) {
  const { data } = await apiClient.get<unknown>("/events", {
    params: cursor ? { cursor } : undefined,
    signal,
  });
  return eventLogPageSchema.parse(data);
}

export function useEventLog() {
  return useInfiniteQuery({
    queryKey: ["events", "log"],
    queryFn: ({ pageParam, signal }) => getEventPage(pageParam, signal),
    initialPageParam: "",
    getNextPageParam: (lastPage) => lastPage.nextCursor,
    refetchOnWindowFocus: false,
  });
}
