import { resolveEnv } from '@/lib/config/env';

describe('resolveEnv', () => {
  it('defaults to the Android emulator host in development', () => {
    expect(resolveEnv({}, true)).toEqual({ apiUrl: 'http://10.0.2.2:8080' });
    expect(resolveEnv({ EXPO_PUBLIC_API_URL: '  ' }, true)).toEqual({
      apiUrl: 'http://10.0.2.2:8080',
    });
  });

  it('uses the configured URL without a trailing slash', () => {
    expect(resolveEnv({ EXPO_PUBLIC_API_URL: 'http://192.168.0.10:8080/' }, true)).toEqual({
      apiUrl: 'http://192.168.0.10:8080',
    });
  });

  it('requires an explicit https URL in production builds', () => {
    expect(() => resolveEnv({}, false)).toThrow('EXPO_PUBLIC_API_URL is required');
    expect(() => resolveEnv({ EXPO_PUBLIC_API_URL: 'http://api.example.com' }, false)).toThrow(
      'https://'
    );
    expect(resolveEnv({ EXPO_PUBLIC_API_URL: 'https://api.example.com' }, false)).toEqual({
      apiUrl: 'https://api.example.com',
    });
  });

  it('rejects values that are not URLs', () => {
    expect(() => resolveEnv({ EXPO_PUBLIC_API_URL: 'api.example.com' }, true)).toThrow(
      'must start with'
    );
  });
});
