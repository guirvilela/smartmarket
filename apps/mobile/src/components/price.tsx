import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { splitCurrency } from '@/lib/format';
import { cn } from '@/lib/utils';

type Size = 'sm' | 'md' | 'lg' | 'xl';

const SIZES: Record<Size, { main: string; aside: string; gap: string }> = {
  sm: { main: 'text-lg leading-6', aside: 'text-xs leading-4', gap: 'gap-0.5' },
  md: { main: 'text-2xl leading-8', aside: 'text-sm leading-5', gap: 'gap-0.5' },
  lg: { main: 'text-4xl leading-10', aside: 'text-lg leading-7', gap: 'gap-1' },
  xl: { main: 'text-5xl leading-[56px]', aside: 'text-xl leading-8', gap: 'gap-1' },
};

/**
 * The one bold element of the design: amount in semibold with "R$" and cents at a smaller size.
 * Tabular figures in Manrope keep columns aligned.
 */
export function Price({
  value,
  size = 'md',
  className,
  tone = 'default',
}: {
  value: number;
  size?: Size;
  className?: string;
  tone?: 'default' | 'muted' | 'primary' | 'destructive';
}) {
  const parts = splitCurrency(value);
  const sizes = SIZES[size];
  const color =
    tone === 'muted'
      ? 'text-muted-foreground'
      : tone === 'primary'
        ? 'text-primary'
        : tone === 'destructive'
          ? 'text-destructive'
          : 'text-foreground';
  return (
    <View
      className={cn('flex-row items-baseline', sizes.gap, className)}
      accessibilityLabel={`R$ ${parts.integer}${parts.fraction}`}>
      <Text className={cn('font-sans-medium', sizes.aside, color)}>{parts.symbol}</Text>
      <Text
        className={cn('font-sans-semibold', sizes.main, color)}
        style={{ fontVariant: ['tabular-nums'] }}>
        {parts.integer}
      </Text>
      <Text
        className={cn('font-sans-medium', sizes.aside, color)}
        style={{ fontVariant: ['tabular-nums'] }}>
        {parts.fraction}
      </Text>
    </View>
  );
}
