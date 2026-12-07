import * as React from 'react';
import { View } from 'react-native';

import { FLOATING_BACK_CLEARANCE, FloatingBackButton } from '@/components/floating-back-button';
import { Screen } from '@/components/screen';
import { Text } from '@/components/ui/text';

/**
 * Detail screens (store, product, purchase, list) share one shape: no navigation header, a round back
 * button floating over the top-left corner, and the content opening with a `HeroHeader`. Anything that
 * must float above the content (cart button, panels) goes in `overlay`, rendered after the scroll view.
 */
export function DetailScreen({
  children,
  overlay,
}: {
  children: React.ReactNode;
  overlay?: React.ReactNode;
}) {
  return (
    <View className="flex-1 bg-background">
      <Screen>{children}</Screen>
      <FloatingBackButton />
      {overlay}
    </View>
  );
}

/** Title block of a detail screen: small eyebrow, large title, then any secondary lines as children. */
export function HeroHeader({
  eyebrow,
  title,
  children,
}: {
  eyebrow?: string | null;
  title: string;
  children?: React.ReactNode;
}) {
  return (
    <View className="gap-1.5" style={{ paddingTop: FLOATING_BACK_CLEARANCE }}>
      {eyebrow ? <Text className="text-sm text-muted-foreground">{eyebrow}</Text> : null}
      <Text
        className="font-sans-bold text-3xl tracking-tight text-foreground"
        accessibilityRole="header">
        {title}
      </Text>
      {children}
    </View>
  );
}
