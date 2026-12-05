import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as React from 'react';

import { createApiClient, type AccessTokenProvider, type ApiClient } from './client';
import { ApiError } from './problem';

const ApiClientContext = React.createContext<ApiClient | null>(null);

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failureCount, error) => {
          // Auth and client errors will not fix themselves by retrying.
          if (error instanceof ApiError && error.status !== undefined && error.status < 500) {
            return false;
          }
          return failureCount < 2;
        },
      },
      mutations: {
        retry: false,
      },
    },
  });
}

export interface ApiProviderProps {
  baseUrl: string;
  getAccessToken: AccessTokenProvider;
  /** Injected in tests; a fresh client is created otherwise. */
  queryClient?: QueryClient;
  children: React.ReactNode;
}

export function ApiProvider({ baseUrl, getAccessToken, queryClient, children }: ApiProviderProps) {
  const [ownQueryClient] = React.useState(createQueryClient);
  const client = React.useMemo(
    () => createApiClient({ baseUrl, getAccessToken }),
    [baseUrl, getAccessToken]
  );
  return (
    <ApiClientContext.Provider value={client}>
      <QueryClientProvider client={queryClient ?? ownQueryClient}>{children}</QueryClientProvider>
    </ApiClientContext.Provider>
  );
}

export function useApiClient(): ApiClient {
  const client = React.useContext(ApiClientContext);
  if (!client) {
    throw new Error('useApiClient must be used inside <ApiProvider>');
  }
  return client;
}
