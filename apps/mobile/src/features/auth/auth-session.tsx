import * as React from 'react';
import { AppState } from 'react-native';

import type { AccessTokenProvider } from '@/lib/api/client';
import { supabase } from '@/lib/supabase';

/**
 * Supabase Auth session consumed by the API client. The access token is kept in memory by this
 * provider while the Supabase client persists the refreshable session in SecureStore.
 */
export interface AuthSession {
  status: 'loading' | 'signed-out' | 'signed-in';
  getAccessToken: AccessTokenProvider;
  email: string | null;
  signIn(email: string, password: string): Promise<void>;
  signUp(email: string, password: string): Promise<boolean>;
  signOut(): Promise<void>;
}

const SIGNED_OUT: AuthSession = {
  status: 'signed-out',
  getAccessToken: async () => null,
  email: null,
  signIn: async () => {},
  signUp: async () => false,
  signOut: async () => {},
};

const AuthSessionContext = React.createContext<AuthSession>(SIGNED_OUT);

export function AuthSessionProvider({
  session,
  children,
}: {
  session?: AuthSession;
  children: React.ReactNode;
}) {
  const [supabaseSession, setSupabaseSession] = React.useState<AuthSession | null>(null);

  React.useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (active) setSupabaseSession(createSession(data.session));
    });
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSupabaseSession(createSession(nextSession));
    });
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
      appState.remove();
    };
  }, []);

  return (
    <AuthSessionContext.Provider value={session ?? supabaseSession ?? { ...SIGNED_OUT, status: 'loading' }}>
      {children}
    </AuthSessionContext.Provider>
  );
}

export function useAuthSession(): AuthSession {
  return React.useContext(AuthSessionContext);
}

function createSession(session: { access_token: string; user: { email?: string | null } } | null): AuthSession {
  return {
    status: session ? 'signed-in' : 'signed-out',
    email: session?.user.email ?? null,
    getAccessToken: async () => session?.access_token ?? null,
    signIn: async (email, password) => {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
    },
    signUp: async (email, password) => {
      const { data, error } = await supabase.auth.signUp({ email, password });
      if (error) throw error;
      return data.session === null;
    },
    signOut: async () => {
      const { error } = await supabase.auth.signOut({ scope: 'local' });
      if (error) throw error;
    },
  };
}
