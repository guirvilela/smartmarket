import type { Session, User } from '@supabase/supabase-js';
import * as React from 'react';

import { supabase } from '@/lib/supabase/client';
import { fromAuthError } from '@/lib/supabase/errors';

export type AuthStatus = 'unconfigured' | 'loading' | 'signed-out' | 'signed-in';

export interface AuthSession {
  status: AuthStatus;
  session: Session | null;
  user: User | null;
  signInWithPassword(email: string, password: string): Promise<void>;
  /** Creates the account; when e-mail confirmation is enabled in Supabase, no session is returned yet. */
  signUp(
    email: string,
    password: string,
    displayName: string
  ): Promise<{ needsEmailConfirmation: boolean }>;
  signOut(): Promise<void>;
}

const AuthSessionContext = React.createContext<AuthSession | null>(null);

export function AuthSessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = React.useState<Session | null>(null);
  const [status, setStatus] = React.useState<AuthStatus>(supabase ? 'loading' : 'unconfigured');

  React.useEffect(() => {
    if (!supabase) return;
    const client = supabase;
    let cancelled = false;

    client.auth
      .getSession()
      .then(({ data }) => {
        if (cancelled) return;
        setSession(data.session);
        setStatus(data.session ? 'signed-in' : 'signed-out');
      })
      .catch(() => {
        if (!cancelled) setStatus('signed-out');
      });

    const { data: subscription } = client.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setStatus(nextSession ? 'signed-in' : 'signed-out');
    });

    return () => {
      cancelled = true;
      subscription.subscription.unsubscribe();
    };
  }, []);

  const value = React.useMemo<AuthSession>(
    () => ({
      status,
      session,
      user: session?.user ?? null,
      async signInWithPassword(email, password) {
        if (!supabase) throw new Error('Supabase não configurado.');
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw fromAuthError(error);
      },
      async signUp(email, password, displayName) {
        if (!supabase) throw new Error('Supabase não configurado.');
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { display_name: displayName.trim() } },
        });
        if (error) throw fromAuthError(error);
        return { needsEmailConfirmation: data.session === null };
      },
      async signOut() {
        if (!supabase) return;
        const { error } = await supabase.auth.signOut();
        if (error) throw fromAuthError(error);
      },
    }),
    [status, session]
  );

  return <AuthSessionContext.Provider value={value}>{children}</AuthSessionContext.Provider>;
}

export function useAuthSession(): AuthSession {
  const context = React.useContext(AuthSessionContext);
  if (!context) {
    throw new Error('useAuthSession must be used inside <AuthSessionProvider>');
  }
  return context;
}
