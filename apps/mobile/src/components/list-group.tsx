import * as React from 'react';
import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

/** Grouped surface: one card per section, rows separated by hairlines (iOS Settings style). */
export function ListGroup({
  title,
  children,
  className,
}: {
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  const rows = React.Children.toArray(children).filter(Boolean);
  return (
    <View className={cn('gap-2', className)}>
      {title ? (
        <Text className="px-1 font-sans-semibold text-lg text-foreground">{title}</Text>
      ) : null}
      <View className="overflow-hidden rounded-xl border border-border bg-card">
        {rows.map((row, index) => (
          <View key={index} className={index > 0 ? 'border-t border-border' : undefined}>
            {row}
          </View>
        ))}
      </View>
    </View>
  );
}

export function ListRow({
  label,
  detail,
  right,
  onPress,
  children,
  className,
}: {
  label?: string;
  detail?: string | null;
  right?: React.ReactNode;
  onPress?: () => void;
  children?: React.ReactNode;
  className?: string;
}) {
  const content = (
    <View className={cn('min-h-14 flex-row items-center gap-3 px-4 py-3', className)}>
      <View className="flex-1 gap-0.5">
        {label ? <Text className="font-sans-medium text-base text-foreground">{label}</Text> : null}
        {detail ? <Text className="text-sm text-muted-foreground">{detail}</Text> : null}
        {children}
      </View>
      {right}
    </View>
  );
  if (!onPress) return content;
  return (
    <Pressable onPress={onPress} className="active:bg-accent" accessibilityRole="button">
      {content}
    </Pressable>
  );
}
