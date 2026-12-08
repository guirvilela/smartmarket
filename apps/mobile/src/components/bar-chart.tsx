import { View } from 'react-native';

import { Text } from '@/components/ui/text';
import { cn } from '@/lib/utils';

export interface Bar {
  key: string;
  /** Axis label under the bar group ("dez"). */
  label: string;
  /** One value per series, in the order of `series`. */
  values: number[];
  /** Short value printed above a single-series bar ("R$ 294"); omitted when empty or with several series. */
  valueLabel?: string;
  /** Drawn in full colour; the other groups use tints. */
  highlighted?: boolean;
}

export interface BarSeries {
  key: string;
  label: string;
  /** Tailwind background classes for highlighted and regular bars of this series. */
  highlightedClassName: string;
  className: string;
}

const DEFAULT_SERIES: BarSeries[] = [
  { key: 'value', label: '', highlightedClassName: 'bg-primary', className: 'bg-primary/30' },
];

const VALUE_LABEL_HEIGHT = 16;
const AXIS_LABEL_HEIGHT = 18;

/**
 * Plain bar chart made of views, no chart library. One or more series are drawn side by side inside each
 * group; bars scale against the largest value of any series, and zero values keep a hairline so the axis
 * reads as continuous. Suited to a handful of groups (months, stores).
 */
export function BarChart({
  bars,
  series = DEFAULT_SERIES,
  height = 140,
  accessibilityLabel,
}: {
  bars: Bar[];
  series?: BarSeries[];
  height?: number;
  accessibilityLabel?: string;
}) {
  const max = Math.max(0, ...bars.flatMap((bar) => bar.values));
  const plotHeight = height - VALUE_LABEL_HEIGHT - AXIS_LABEL_HEIGHT - 8;
  const single = series.length === 1;
  return (
    <View className="gap-3">
      <View
        className="flex-row items-end gap-2"
        style={{ height }}
        accessibilityRole="image"
        accessibilityLabel={accessibilityLabel}>
        {bars.map((bar) => (
          <View key={bar.key} className="flex-1 items-center justify-end">
            <Text
              className="text-[10px] text-muted-foreground"
              numberOfLines={1}
              style={{ height: VALUE_LABEL_HEIGHT, fontVariant: ['tabular-nums'] }}>
              {single && (bar.values[0] ?? 0) > 0 ? bar.valueLabel : ''}
            </Text>
            <View className="w-full flex-row items-end gap-0.5" style={{ marginTop: 4 }}>
              {series.map((entry, index) => {
                const value = bar.values[index] ?? 0;
                const barHeight = max > 0 && value > 0 ? Math.max((value / max) * plotHeight, 4) : 2;
                return (
                  <View
                    key={entry.key}
                    className={cn(
                      'flex-1 rounded-t-md',
                      value > 0
                        ? bar.highlighted
                          ? entry.highlightedClassName
                          : entry.className
                        : 'bg-border'
                    )}
                    style={{ height: barHeight }}
                  />
                );
              })}
            </View>
            <Text
              className={cn(
                'pt-1 text-xs',
                bar.highlighted ? 'font-sans-semibold text-foreground' : 'text-muted-foreground'
              )}
              style={{ height: AXIS_LABEL_HEIGHT }}>
              {bar.label}
            </Text>
          </View>
        ))}
      </View>
      {single ? null : (
        <View className="flex-row flex-wrap gap-x-4 gap-y-1">
          {series.map((entry) => (
            <View key={entry.key} className="flex-row items-center gap-1.5">
              <View className={cn('size-2.5 rounded-full', entry.highlightedClassName)} />
              <Text className="text-xs text-muted-foreground">{entry.label}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}
