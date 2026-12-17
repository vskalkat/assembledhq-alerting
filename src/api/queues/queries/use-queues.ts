import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { queueListSchema } from "../queue-list-contract";

export function useQueues() {
  return useQuery({
    queryKey: ["queues", "list"],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<unknown>("/queues", { signal });
      return queueListSchema.parse(data);
    },
  });
}
