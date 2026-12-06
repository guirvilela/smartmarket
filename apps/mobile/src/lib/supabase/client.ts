import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState } from 'react-native';

import { env } from '@/lib/config/env';

import type { Database } from './database.types';

export type AppSupabaseClient = SupabaseClient<Database>;

function createAppClient(): AppSupabaseClient | null {
  if (!env) {
    return null;
  }
  const client = createClient<Database>(env.supabaseUrl, env.supabaseAnonKey, {
    auth: {
      storage: AsyncStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  // Refresh tokens only while the app is in the foreground (recommended by Supabase for React Native).
  AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      client.auth.startAutoRefresh();
    } else {
      client.auth.stopAutoRefresh();
    }
  });

  return client;
}

/** `null` when EXPO_PUBLIC_SUPABASE_* are missing; screens show setup instructions in that case. */
export const supabase: AppSupabaseClient | null = createAppClient();

/** Use inside code paths that only run when the app is configured. */
export function requireSupabase(): AppSupabaseClient {
  if (!supabase) {
    throw new Error(
      'Supabase não configurado. Defina EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_ANON_KEY.'
    );
  }
  return supabase;
}
