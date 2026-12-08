import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import * as React from 'react';

import { AuthSessionProvider } from '@/features/auth/auth-session';
import { AppearanceProvider } from '@/features/settings/appearance';
import { AppError } from '@/lib/supabase/errors';

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        retry: (failureCount, error) => {
          // Permission and validation errors will not fix themselves by retrying.
          if (
            error instanceof AppError &&
            error.code !== 'NETWORK' &&
            !error.code.startsWith('DB_5')
          ) {
            return false;
          }
          return failureCount < 2;
        },
      },
      mutations: { retry: false },
    },
  });
}

export function AppProviders({ children }: { children: React.ReactNode }) {
  const [queryClient] = React.useState(createQueryClient);
  return (
    <QueryClientProvider client={queryClient}>
      <AppearanceProvider>
        <AuthSessionProvider>{children}</AuthSessionProvider>
      </AppearanceProvider>
    </QueryClientProvider>
  );
}
