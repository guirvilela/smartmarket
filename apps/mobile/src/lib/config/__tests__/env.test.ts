import { resolveEnv } from '@/lib/config/env';

describe('resolveEnv', () => {
  it('defaults to the Android emulator host in development', () => {
    expect(resolveEnv({}, true)).toMatchObject({ supabaseUrl: 'https://qrbshrvumrngyucwnqqj.supabase.co' });
  });

  it('uses the configured URL without a trailing slash', () => {
    expect(resolveEnv({ EXPO_PUBLIC_SUPABASE_URL: 'https://supabase.test/' }, true)).toMatchObject({
      supabaseUrl: 'https://supabase.test',
    });
  });

  it('requires an https Supabase URL', () => {
    expect(() => resolveEnv({ EXPO_PUBLIC_SUPABASE_URL: 'http://supabase.test' }, false)).toThrow(
      'https://'
    );
    expect(resolveEnv({ EXPO_PUBLIC_SUPABASE_URL: 'https://supabase.test' }, false)).toMatchObject({
      supabaseUrl: 'https://supabase.test',
    });
  });

  it('rejects values that are not URLs', () => {
    expect(() => resolveEnv({ EXPO_PUBLIC_SUPABASE_URL: 'supabase.test' }, true)).toThrow(
      'https://'
    );
  });
});
