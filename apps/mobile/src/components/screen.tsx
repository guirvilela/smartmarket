import * as React from 'react';
import { Platform, ScrollView, View, type ScrollViewProps } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { cn } from '@/lib/utils';

interface ScreenProps extends Omit<ScrollViewProps, 'children'> {
  children?: React.ReactNode;
  /** Render inside a ScrollView (default) or a plain View for screens that own a FlatList. */
  scroll?: boolean;
  /** Add top inset padding; off when a navigation header is shown. */
  topInset?: boolean;
  className?: string;
}

export function Screen({
  children,
  scroll = true,
  topInset = true,
  className,
  ...props
}: ScreenProps) {
  const insets = useSafeAreaInsets();
  // Under a native header, iOS lays the screen out beneath the bar (always on iOS 26, where the header is
  // translucent Liquid Glass), so the ScrollView must take its insets from the system or its first rows
  // end up under the header. That adjustment also covers the home indicator, hence no manual bottom inset.
  // Android keeps the header opaque and the content below it; headerless screens pad by hand.
  const systemInsets = scroll && !topInset && Platform.OS === 'ios';
  const padding = {
    paddingTop: topInset ? insets.top + 16 : 16,
    paddingBottom: (systemInsets ? 0 : insets.bottom) + 24,
  };
  if (!scroll) {
    return (
      <View className={cn('flex-1 bg-background px-5', className)} style={padding}>
        {children}
      </View>
    );
  }
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName={cn('gap-6 px-5', className)}
      contentContainerStyle={padding}
      contentInsetAdjustmentBehavior={systemInsets ? 'automatic' : 'never'}
      keyboardShouldPersistTaps="handled"
      {...props}>
      {children}
    </ScrollView>
  );
}
