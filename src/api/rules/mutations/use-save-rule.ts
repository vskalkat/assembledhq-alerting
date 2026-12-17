import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { rulesQueryKey } from "../queries/use-rules";
import { ruleSchema, type RuleInputType } from "../rule-contract";

export function useSaveRule(id?: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: RuleInputType) => {
      const response = id
        ? await apiClient.put<unknown>(`/rules/${id}`, input)
        : await apiClient.post<unknown>("/rules", input);
      return ruleSchema.parse(response.data);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: rulesQueryKey }),
  });
}
