import * as React from 'react';

import type { AccessTokenProvider } from '@/lib/api/client';

/**
 * Authentication seam consumed by the API client. Firebase Authentication (e-mail/password and
 * Google) plugs in here in Task 10; until then the app has no session and every call to /api/** is
 * anonymous, which the API answers with 401.
 */
export interface AuthSession {
  status: 'loading' | 'signed-out' | 'signed-in';
  getAccessToken: AccessTokenProvider;
}

const SIGNED_OUT: AuthSession = {
  status: 'signed-out',
  getAccessToken: async () => null,
};

const AuthSessionContext = React.createContext<AuthSession>(SIGNED_OUT);

export function AuthSessionProvider({
  session = SIGNED_OUT,
  children,
}: {
  session?: AuthSession;
  children: React.ReactNode;
}) {
  return <AuthSessionContext.Provider value={session}>{children}</AuthSessionContext.Provider>;
}

export function useAuthSession(): AuthSession {
  return React.useContext(AuthSessionContext);
}
