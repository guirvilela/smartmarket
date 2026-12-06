/**
 * Build-time configuration. Expo inlines `process.env.EXPO_PUBLIC_*` when bundling, so these values
 * are public by definition. The Supabase publishable (anon) key is meant to ship inside client apps:
 * every table is protected by Row Level Security (see supabase/migrations). The database password and
 * the service_role key must never appear here.
 */
export interface Env {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

/** The project used during development; override with EXPO_PUBLIC_SUPABASE_* for another environment. */
const DEFAULT_SUPABASE_URL = 'https://qrbshrvumrngyucwnqqj.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Sn2-5ccICFACIk9uZzS2YA_fs-ucpyU';

export function resolveEnv(
  source: Record<string, string | undefined> = process.env,
  useDefaults = true
): Env | null {
  const supabaseUrl = (
    source.EXPO_PUBLIC_SUPABASE_URL?.trim() || (useDefaults ? DEFAULT_SUPABASE_URL : '')
  ).replace(/\/+$/, '');
  const supabaseAnonKey =
    source.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ||
    source.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim() ||
    (useDefaults ? DEFAULT_SUPABASE_PUBLISHABLE_KEY : '');
  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }
  if (!/^https?:\/\/[^/]+$/i.test(supabaseUrl)) {
    throw new Error(
      `EXPO_PUBLIC_SUPABASE_URL must be a plain origin such as https://xyz.supabase.co (got "${supabaseUrl}")`
    );
  }
  return { supabaseUrl, supabaseAnonKey };
}

/** `null` only when defaults are disabled and the variables are missing; the UI explains how to set them. */
export const env: Env | null = resolveEnv();
