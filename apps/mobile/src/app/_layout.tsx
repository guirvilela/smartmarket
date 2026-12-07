import '@/global.css';

import { PortalHost } from '@rn-primitives/portal';
import { Stack } from 'expo-router';
import { ThemeProvider } from 'expo-router/react-navigation';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useColorScheme } from 'nativewind';
import * as React from 'react';

import { useAuthSession } from '@/features/auth/auth-session';
import { SetupScreen } from '@/features/setup/setup-screen';
import { useAppFonts } from '@/lib/fonts';
import { NAV_THEME } from '@/lib/theme';
import { AppProviders } from '@/providers/app-providers';

export { ErrorBoundary } from 'expo-router';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Already hidden or not available (web); nothing to do.
});

export default function RootLayout() {
  const { colorScheme } = useColorScheme();
  const [fontsLoaded, fontError] = useAppFonts();
  const ready = fontsLoaded || fontError !== null;
  const scheme = colorScheme ?? 'light';

  if (!ready) {
    return null;
  }

  return (
    <ThemeProvider value={NAV_THEME[scheme]}>
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <AppProviders>
        <RootNavigator />
      </AppProviders>
      <PortalHost />
    </ThemeProvider>
  );
}

function RootNavigator() {
  const { status } = useAuthSession();

  React.useEffect(() => {
    if (status !== 'loading') {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [status]);

  if (status === 'unconfigured') {
    return <SetupScreen />;
  }
  if (status === 'loading') {
    return null;
  }

  const signedIn = status === 'signed-in';
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen
          name="scanner"
          options={{ presentation: 'fullScreenModal', animation: 'slide_from_bottom' }}
        />
        <Stack.Screen name="import" />
        <Stack.Screen name="purchases/[id]" />
        <Stack.Screen name="products/[id]" />
        <Stack.Screen name="stores/[id]" />
        <Stack.Screen name="lists/[id]" />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
    </Stack>
  );
}
