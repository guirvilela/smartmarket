import {
  AtkinsonHyperlegibleNext_400Regular,
  AtkinsonHyperlegibleNext_500Medium,
  AtkinsonHyperlegibleNext_700Bold,
} from '@expo-google-fonts/atkinson-hyperlegible-next';
import {
  BarlowCondensed_600SemiBold,
  BarlowCondensed_700Bold,
} from '@expo-google-fonts/barlow-condensed';
import { useFonts } from 'expo-font';

/**
 * Atkinson Hyperlegible Next for interface text (designed for legibility at a glance, unambiguous
 * digits); Barlow Condensed for prices and large numerals, echoing supermarket offer posters.
 */
export const FONTS = {
  AtkinsonHyperlegibleNext_400Regular,
  AtkinsonHyperlegibleNext_500Medium,
  AtkinsonHyperlegibleNext_700Bold,
  BarlowCondensed_600SemiBold,
  BarlowCondensed_700Bold,
} as const;

export function useAppFonts() {
  return useFonts(FONTS);
}
