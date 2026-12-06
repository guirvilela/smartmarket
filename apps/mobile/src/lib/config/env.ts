/**
 * Build-time configuration. Expo inlines `process.env.EXPO_PUBLIC_*` when bundling, so these values
 * are public by definition: never place secrets here.
 */
export interface Env {
  supabaseUrl: string;
  supabasePublishableKey: string;
}

const DEFAULT_SUPABASE_URL = 'https://qrbshrvumrngyucwnqqj.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_Sn2-5ccICFACIk9uZzS2YA_fs-ucpyU';

export function resolveEnv(
  source: Record<string, string | undefined> = process.env,
  isDevelopment: boolean = __DEV__
): Env {
  const supabaseUrl = source.EXPO_PUBLIC_SUPABASE_URL?.trim() || DEFAULT_SUPABASE_URL;
  const supabasePublishableKey =
    source.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() || DEFAULT_SUPABASE_PUBLISHABLE_KEY;
  if (!/^https:\/\//i.test(supabaseUrl)) {
    throw new Error('EXPO_PUBLIC_SUPABASE_URL must use https://');
  }
  if (!supabasePublishableKey) {
    throw new Error('EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY is required');
  }
  return { supabaseUrl: supabaseUrl.replace(/\/+$/, ''), supabasePublishableKey };
}

export const env: Env = resolveEnv();
