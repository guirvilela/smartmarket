import * as React from 'react';

import { AuthSessionProvider } from '@/features/auth/auth-session';

/**
 * Composition root for app-wide providers. Supabase owns authentication and data access directly.
 */
export function AppProviders({ children }: { children: React.ReactNode }) {
  return <AuthSessionProvider>{children}</AuthSessionProvider>;
}
