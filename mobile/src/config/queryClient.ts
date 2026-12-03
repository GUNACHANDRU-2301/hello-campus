import { QueryClient } from '@tanstack/react-query';

import { BackendNotConnectedError, isUnauthorizedApiError } from '../api/apiErrors';

/** Creates TanStack Query client that never retries BackendNotConnectedError or 401 errors. */
export function createAppQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => {
          if (error instanceof BackendNotConnectedError || isUnauthorizedApiError(error)) {
            return false;
          }
          return failureCount < 1;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}
