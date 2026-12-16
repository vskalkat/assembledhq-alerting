import { isServer, QueryClient } from "@tanstack/react-query";

let browserClient: QueryClient | undefined;

export function getQueryClient(): QueryClient {
  if (isServer) return new QueryClient();

  return (browserClient ??= new QueryClient());
}
