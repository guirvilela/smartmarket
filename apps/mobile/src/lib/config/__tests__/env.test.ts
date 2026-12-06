import { resolveEnv } from '@/lib/config/env';

describe('resolveEnv', () => {
  it('falls back to the development project when nothing is configured', () => {
    expect(resolveEnv({})).toEqual({
      supabaseUrl: 'https://qrbshrvumrngyucwnqqj.supabase.co',
      supabaseAnonKey: expect.stringMatching(/^sb_publishable_/),
    });
  });

  it('returns null when defaults are disabled and credentials are missing', () => {
    expect(resolveEnv({}, false)).toBeNull();
    expect(resolveEnv({ EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co' }, false)).toBeNull();
  });

  it('prefers the configured project and strips trailing slashes', () => {
    expect(
      resolveEnv({
        EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co/',
        EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x',
      })
    ).toEqual({
      supabaseUrl: 'https://abc.supabase.co',
      supabaseAnonKey: 'sb_publishable_x',
    });
  });

  it('accepts the legacy anon key variable and local origins', () => {
    expect(
      resolveEnv(
        { EXPO_PUBLIC_SUPABASE_URL: 'http://10.0.2.2:54321', EXPO_PUBLIC_SUPABASE_ANON_KEY: 'key' },
        false
      )
    ).toEqual({
      supabaseUrl: 'http://10.0.2.2:54321',
      supabaseAnonKey: 'key',
    });
  });

  it('rejects URLs with paths', () => {
    expect(() =>
      resolveEnv({
        EXPO_PUBLIC_SUPABASE_URL: 'https://abc.supabase.co/rest/v1',
        EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'k',
      })
    ).toThrow('plain origin');
  });
});
