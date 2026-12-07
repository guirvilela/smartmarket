import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

export interface Bar {
  key: string;
  /** Axis label under the bar ("dez"). */
  label: string;
  value: number;
  /** Short value printed above the bar ("R$ 294"); omitted when empty. */
  valueLabel?: string;
  /** Drawn in the accent colour; the others use a tint of it. */
  highlighted?: boolean;
}

const VALUE_LABEL_HEIGHT = 16;
const AXIS_LABEL_HEIGHT = 18;

/**
 * Plain bar chart made of views, no chart library: bars scale against the largest value, zero values
 * keep a hairline so the axis reads as continuous. Suited to a handful of bars (months, stores).
 */
export function BarChart({
  bars,
  height = 140,
  accessibilityLabel,
}: {
  bars: Bar[];
  height?: number;
  accessibilityLabel?: string;
}) {
  const max = Math.max(0, ...bars.map((bar) => bar.value));
  const plotHeight = height - VALUE_LABEL_HEIGHT - AXIS_LABEL_HEIGHT - 8;
  return (
    <View
      className="flex-row items-end gap-2"
      style={{ height }}
      accessibilityRole="image"
      accessibilityLabel={accessibilityLabel}>
      {bars.map((bar) => {
        const barHeight = max > 0 && bar.value > 0 ? Math.max((bar.value / max) * plotHeight, 4) : 2;
        return (
          <View key={bar.key} className="flex-1 items-center justify-end">
            <Text
              className="text-[10px] text-muted-foreground"
              numberOfLines={1}
              style={{ height: VALUE_LABEL_HEIGHT, fontVariant: ['tabular-nums'] }}>
              {bar.value > 0 ? bar.valueLabel : ''}
            </Text>
            <View
              className={cn(
                'w-full rounded-t-md',
                bar.highlighted ? 'bg-primary' : bar.value > 0 ? 'bg-primary/30' : 'bg-border'
              )}
              style={{ height: barHeight, marginTop: 4 }}
            />
            <Text
              className={cn(
                'pt-1 text-xs',
                bar.highlighted ? 'font-sans-semibold text-foreground' : 'text-muted-foreground'
              )}
              style={{ height: AXIS_LABEL_HEIGHT }}>
              {bar.label}
            </Text>
          </View>
        );
      })}
    </View>
  );
}
