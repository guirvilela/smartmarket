import * as React from 'react';
import { ScrollView, View, type ScrollViewProps } from 'react-native';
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
  const padding = {
    paddingTop: topInset ? insets.top + 16 : 16,
    paddingBottom: insets.bottom + 24,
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
      keyboardShouldPersistTaps="handled"
      {...props}>
      {children}
    </ScrollView>
  );
}
