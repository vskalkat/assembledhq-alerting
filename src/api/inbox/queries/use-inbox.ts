import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { inboxSchema } from "../inbox-contract";

export function useInbox() {
  return useQuery({
    queryKey: ["inbox"],
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<unknown>("/inbox", { signal });
      return inboxSchema.parse(data);
    },
  });
}
