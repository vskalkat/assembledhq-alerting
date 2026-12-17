import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { rulesSchema } from "../rule-contract";

export const rulesQueryKey = ["rules"] as const;

export function useRules() {
  return useQuery({
    queryKey: rulesQueryKey,
    queryFn: async ({ signal }) => {
      const { data } = await apiClient.get<unknown>("/rules", { signal });
      return rulesSchema.parse(data);
    },
  });
}
