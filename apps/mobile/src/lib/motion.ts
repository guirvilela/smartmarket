import * as Haptics from 'expo-haptics';
import * as React from 'react';
import { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

/** Shared easing/duration tokens so every press/entrance animation in the app reads the same way. */
export const EASE_OUT = Easing.bezier(0.23, 1, 0.32, 1);
export const PRESS_DURATION = 120;
export const PRESS_SCALE = 0.97;
/** Stagger step for list entrances (StoreCard, PurchaseCard…): kept short so it never blocks input. */
export const ENTRANCE_STAGGER_MS = 45;

/**
 * Press feedback for buttons and tappable cards: a 3% scale-down on press-in, eased back on release.
 * Runs entirely on the UI thread (Reanimated), so it never competes with JS work triggered by the tap.
 * `haptic` adds a light selection tick, matching the referenced apps (Revolut, Monzo, iFood) for
 * primary actions; skip it on `link`/`ghost`-style controls, which read as text rather than buttons.
 */
export function usePressScale(options: { haptic?: boolean } = {}) {
  const { haptic = false } = options;
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const onPressIn = React.useCallback(() => {
    // eslint-disable-next-line react-hooks/immutability -- Reanimated SharedValues mutate via `.value`.
    scale.value = withTiming(PRESS_SCALE, { duration: PRESS_DURATION, easing: EASE_OUT });
    if (haptic) Haptics.selectionAsync();
  }, [haptic, scale]);

  const onPressOut = React.useCallback(() => {
    // eslint-disable-next-line react-hooks/immutability -- see onPressIn above.
    scale.value = withTiming(1, { duration: PRESS_DURATION, easing: EASE_OUT });
  }, [scale]);

  return { style, onPressIn, onPressOut };
}
