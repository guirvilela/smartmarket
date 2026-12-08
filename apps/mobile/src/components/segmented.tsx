import { Pressable, View } from 'react-native';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
}

/** Two or three mutually exclusive choices in a pill row (scope filters, visibility pickers). */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: SegmentOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  return (
    <View
      className={cn('flex-row rounded-full border border-border bg-card p-1', className)}
      accessibilityRole="radiogroup">
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="radio"
            accessibilityState={{ selected }}
            className={cn(
              'flex-1 items-center rounded-full px-3 py-1.5',
              selected ? 'bg-primary' : 'active:bg-accent'
            )}>
            <Text
              className={cn(
                'font-sans-medium text-sm',
                selected ? 'text-primary-foreground' : 'text-foreground'
              )}>
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
