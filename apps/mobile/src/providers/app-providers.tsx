import * as React from 'react';

import { AuthSessionProvider, useAuthSession } from '@/features/auth/auth-session';
import { ApiProvider } from '@/lib/api';
import { env } from '@/lib/config/env';

/**
 * Composition root for app-wide providers: authentication session first, then the API client that
 * reads tokens from it. Navigation theme and portals stay in the root layout.
 */
export function AppProviders({ children }: { children: React.ReactNode }) {
  return (
    <AuthSessionProvider>
      <ApiWithSession>{children}</ApiWithSession>
    </AuthSessionProvider>
  );
}

function ApiWithSession({ children }: { children: React.ReactNode }) {
  const { getAccessToken } = useAuthSession();
  return (
    <ApiProvider baseUrl={env.apiUrl} getAccessToken={getAccessToken}>
      {children}
    </ApiProvider>
  );
}
