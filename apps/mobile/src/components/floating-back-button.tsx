import { router } from 'expo-router';
import { ChevronLeftIcon } from 'lucide-react-native';
import { Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/icon';

/** Clearance a hero header needs above its first line so the button never overlaps it. */
export const FLOATING_BACK_CLEARANCE = 48;

/**
 * Round back button floating over the top-left corner of screens that have no navigation header, so the
 * content (store name, address) can own the top of the screen. Place it after the scrolling content so it
 * stays on top.
 */
export function FloatingBackButton({ label = 'Voltar' }: { label?: string }) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={8}
      className="absolute left-4 size-10 items-center justify-center rounded-full border border-border bg-card active:bg-accent"
      style={{
        top: insets.top + 8,
        shadowColor: '#000',
        shadowOpacity: 0.08,
        shadowRadius: 6,
        shadowOffset: { width: 0, height: 2 },
        elevation: 3,
      }}>
      <Icon as={ChevronLeftIcon} size={22} className="text-foreground" />
    </Pressable>
  );
}
