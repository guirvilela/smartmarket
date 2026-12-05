import type { ConfigContext, ExpoConfig } from 'expo/config';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

/**
 * Dynamic configuration layered over app.json.
 *
 * Firebase is activated only when `google-services.json` is present (see docs/firebase-setup.md), so the
 * project builds and runs without it. When the file arrives, the Firebase config plugins are added here.
 */
const GOOGLE_SERVICES_FILE = './google-services.json';

export default ({ config }: ConfigContext): ExpoConfig => {
  const firebaseConfigured = existsSync(resolve(__dirname, GOOGLE_SERVICES_FILE));
  return {
    ...config,
    name: config.name ?? 'Smart Compras',
    slug: config.slug ?? 'smart-compras',
    android: {
      ...config.android,
      ...(firebaseConfigured ? { googleServicesFile: GOOGLE_SERVICES_FILE } : {}),
    },
    plugins: [...(config.plugins ?? []), ...(firebaseConfigured ? firebasePlugins() : [])],
    extra: {
      ...config.extra,
      firebaseConfigured,
    },
  };
};

function firebasePlugins(): NonNullable<ExpoConfig['plugins']> {
  // Installed in Task 10 together with the native auth modules; listed here so the switch is in one place.
  return ['@react-native-firebase/app', '@react-native-firebase/auth'];
}
