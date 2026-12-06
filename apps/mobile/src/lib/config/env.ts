/**
 * Build-time configuration. Expo inlines `process.env.EXPO_PUBLIC_*` when bundling, so these values
 * are public by definition. The Supabase anon key is meant to be public: every table is protected by
 * Row Level Security (see supabase/migrations).
 */
export interface Env {
  supabaseUrl: string;
  supabaseAnonKey: string;
}

export function resolveEnv(source: Record<string, string | undefined> = process.env): Env | null {
  const supabaseUrl = source.EXPO_PUBLIC_SUPABASE_URL?.trim().replace(/\/+$/, '');
  const supabaseAnonKey = source.EXPO_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!supabaseUrl || !supabaseAnonKey) {
    return null;
  }
  if (
    !/^https:\/\/[a-z0-9-]+\.supabase\.(co|in|red)$/i.test(supabaseUrl) &&
    !/^https?:\/\/[^/]+$/i.test(supabaseUrl)
  ) {
    throw new Error(
      `EXPO_PUBLIC_SUPABASE_URL must be a plain origin such as https://xyz.supabase.co (got "${supabaseUrl}")`
    );
  }
  return { supabaseUrl, supabaseAnonKey };
}

/** `null` when the app was started without Supabase credentials; the UI explains how to set them. */
export const env: Env | null = resolveEnv();
