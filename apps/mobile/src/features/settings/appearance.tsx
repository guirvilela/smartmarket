import AsyncStorage from '@react-native-async-storage/async-storage';
import { useColorScheme } from 'nativewind';
import * as React from 'react';

export type Appearance = 'light' | 'dark' | 'system';

export const APPEARANCE_OPTIONS: { value: Appearance; label: string; detail: string }[] = [
  { value: 'system', label: 'Automático', detail: 'Segue a configuração do celular' },
  { value: 'light', label: 'Claro', detail: 'Fundo claro, sempre' },
  { value: 'dark', label: 'Escuro', detail: 'Fundo escuro, sempre' },
];

const STORAGE_KEY = 'smart-compras.appearance';

interface AppearanceContextValue {
  appearance: Appearance;
  setAppearance: (value: Appearance) => void;
}

const AppearanceContext = React.createContext<AppearanceContextValue>({
  appearance: 'system',
  setAppearance: () => {},
});

function isAppearance(value: unknown): value is Appearance {
  return value === 'light' || value === 'dark' || value === 'system';
}

/**
 * Light/dark preference: persisted on the device and applied through NativeWind's colour scheme, which the
 * root layout already mirrors into the navigation theme and status bar.
 */
export function AppearanceProvider({ children }: { children: React.ReactNode }) {
  const { setColorScheme } = useColorScheme();
  const [appearance, setAppearanceState] = React.useState<Appearance>('system');

  React.useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((stored) => {
        if (cancelled || !isAppearance(stored)) return;
        setAppearanceState(stored);
        setColorScheme(stored);
      })
      .catch(() => {
        // No stored preference (or storage unavailable): keep following the system.
      });
    return () => {
      cancelled = true;
    };
  }, [setColorScheme]);

  const setAppearance = React.useCallback(
    (value: Appearance) => {
      setAppearanceState(value);
      setColorScheme(value);
      AsyncStorage.setItem(STORAGE_KEY, value).catch(() => {});
    },
    [setColorScheme]
  );

  const contextValue = React.useMemo(
    () => ({ appearance, setAppearance }),
    [appearance, setAppearance]
  );
  return <AppearanceContext.Provider value={contextValue}>{children}</AppearanceContext.Provider>;
}

export function useAppearance(): AppearanceContextValue {
  return React.useContext(AppearanceContext);
}
