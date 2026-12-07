import { QueryClient } from "@tanstack/react-query";

import { ApiHttpError } from "./apiClient";

export function createAdminQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => {
          if (failureCount >= 1) return false;
          if (error instanceof ApiHttpError) {
            return error.statusCode === 0 || error.statusCode >= 500;
          }
          return true;
        },
        retryDelay: () => (import.meta.env.MODE === "test" ? 10 : 1000),
        staleTime: 30_000,
      },
      mutations: { retry: false },
    },
  });
}
