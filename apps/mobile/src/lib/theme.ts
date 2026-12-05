import { DarkTheme, DefaultTheme, type Theme } from 'expo-router/react-navigation';

/**
 * Mirror of the CSS variables in src/global.css, for places that need plain color strings
 * (navigation theme, status bar, native components).
 */
export const THEME = {
  light: {
    background: 'hsl(105 20% 96%)',
    foreground: 'hsl(148 25% 10%)',
    card: 'hsl(0 0% 100%)',
    cardForeground: 'hsl(148 25% 10%)',
    primary: 'hsl(137 65% 34%)',
    primaryForeground: 'hsl(0 0% 100%)',
    muted: 'hsl(120 15% 92%)',
    mutedForeground: 'hsl(139 8% 39%)',
    destructive: 'hsl(8 65% 48%)',
    attention: 'hsl(45 86% 62%)',
    border: 'hsl(128 11% 85%)',
  },
  dark: {
    background: 'hsl(147 23% 8%)',
    foreground: 'hsl(120 16% 93%)',
    card: 'hsl(132 18% 11%)',
    cardForeground: 'hsl(120 16% 93%)',
    primary: 'hsl(138 49% 47%)',
    primaryForeground: 'hsl(147 23% 8%)',
    muted: 'hsl(135 16% 15%)',
    mutedForeground: 'hsl(137 7% 63%)',
    destructive: 'hsl(9 72% 56%)',
    attention: 'hsl(45 86% 62%)',
    border: 'hsl(139 16% 20%)',
  },
} as const;

export type ColorScheme = keyof typeof THEME;

export const NAV_THEME: Record<ColorScheme, Theme> = {
  light: {
    ...DefaultTheme,
    colors: {
      background: THEME.light.background,
      border: THEME.light.border,
      card: THEME.light.card,
      notification: THEME.light.destructive,
      primary: THEME.light.primary,
      text: THEME.light.foreground,
    },
  },
  dark: {
    ...DarkTheme,
    colors: {
      background: THEME.dark.background,
      border: THEME.dark.border,
      card: THEME.dark.card,
      notification: THEME.dark.destructive,
      primary: THEME.dark.primary,
      text: THEME.dark.foreground,
    },
  },
};
