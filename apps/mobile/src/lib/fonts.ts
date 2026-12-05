import {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
} from '@expo-google-fonts/manrope';
import { useFonts } from 'expo-font';

/**
 * One family for everything: Manrope, a contemporary geometric sans with tabular numerals, so prices
 * align in columns. Hierarchy comes from size and weight, never from a second typeface.
 */
export const FONTS = {
  Manrope_400Regular,
  Manrope_500Medium,
  Manrope_600SemiBold,
  Manrope_700Bold,
} as const;

export function useAppFonts() {
  return useFonts(FONTS);
}
