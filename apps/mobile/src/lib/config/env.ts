/**
 * Build-time configuration. Expo inlines `process.env.EXPO_PUBLIC_*` when bundling, so these values
 * are public by definition: never place secrets here.
 */
export interface Env {
  apiUrl: string;
}

const ANDROID_EMULATOR_HOST_URL = 'http://10.0.2.2:8080';

export function resolveEnv(
  source: Record<string, string | undefined> = process.env,
  isDevelopment: boolean = __DEV__
): Env {
  const configured = source.EXPO_PUBLIC_API_URL?.trim();
  const apiUrl = configured && configured.length > 0 ? configured : undefined;

  if (!apiUrl) {
    if (isDevelopment) {
      return { apiUrl: ANDROID_EMULATOR_HOST_URL };
    }
    throw new Error('EXPO_PUBLIC_API_URL is required for production builds');
  }
  if (!/^https?:\/\//i.test(apiUrl)) {
    throw new Error(`EXPO_PUBLIC_API_URL must start with http:// or https:// (got "${apiUrl}")`);
  }
  if (!isDevelopment && !apiUrl.toLowerCase().startsWith('https://')) {
    throw new Error('EXPO_PUBLIC_API_URL must use https:// in production builds');
  }
  return { apiUrl: apiUrl.replace(/\/+$/, '') };
}

export const env: Env = resolveEnv();
