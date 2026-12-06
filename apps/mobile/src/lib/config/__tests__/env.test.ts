import { resolveEnv } from '@/lib/config/env';

describe('resolveEnv', () => {
  it('returns null when credentials are missing', () => {
    expect(resolveEnv({})).toBeNull();
    expect(resolveEnv({ EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co' })).toBeNull();
  });

  it('accepts a Supabase project URL and strips trailing slashes', () => {
    expect(
      resolveEnv({
        EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co/',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: 'key',
      })
    ).toEqual({
      supabaseUrl: 'https://abc.supabase.co',
      supabaseAnonKey: 'key',
    });
  });

  it('accepts a self-hosted or local origin', () => {
    expect(
      resolveEnv({
        EXPO_PUBLIC_SUPABASE_URL: 'http://10.0.2.2:54321',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: 'key',
      })?.supabaseUrl
    ).toBe('http://10.0.2.2:54321');
  });

  it('rejects URLs with paths', () => {
    expect(() =>
      resolveEnv({
        EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co/rest/v1',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: 'key',
      })
    ).toThrow('plain origin');
  });
});
