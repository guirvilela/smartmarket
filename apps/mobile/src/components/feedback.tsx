import { ActivityIndicator, View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { toAppError } from '@/lib/supabase/errors';
import { THEME } from '@/lib/theme';
import { cn } from '@/lib/utils';

export function ErrorNote({
  error,
  onRetry,
  className,
}: {
  error: unknown;
  onRetry?: () => void;
  className?: string;
}) {
  const appError = toAppError(error);
  return (
    <View
      className={cn(
        'gap-3 rounded-xl border border-destructive/30 bg-destructive/5 p-4',
        className
      )}
      accessibilityRole="alert">
      <Text className="font-sans-medium text-destructive">{appError.message}</Text>
      {appError.code !== 'UNKNOWN' ? (
        <Text className="text-xs text-muted-foreground">Código: {appError.code}</Text>
      ) : null}
      {onRetry ? (
        <Button variant="outline" size="sm" onPress={onRetry} className="self-start">
          <Text>Tentar de novo</Text>
        </Button>
      ) : null}
    </View>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <View className="items-start gap-2 rounded-xl border border-dashed border-border p-5">
      <Text className="font-sans-semibold text-base text-foreground">{title}</Text>
      {description ? <Text className="text-sm text-muted-foreground">{description}</Text> : null}
      {action ? <View className="pt-2">{action}</View> : null}
    </View>
  );
}

export function Loading({ label = 'Carregando…' }: { label?: string }) {
  return (
    <View className="flex-row items-center gap-3 py-6">
      <ActivityIndicator color={THEME.light.primary} />
      <Text className="text-muted-foreground">{label}</Text>
    </View>
  );
}

export function Badge({
  children,
  tone = 'neutral',
}: {
  children: string;
  tone?: 'neutral' | 'primary' | 'attention' | 'destructive';
}) {
  const classes = {
    neutral: 'bg-secondary text-secondary-foreground',
    primary: 'bg-primary/10 text-primary',
    attention: 'bg-attention/15 text-attention',
    destructive: 'bg-destructive/10 text-destructive',
  }[tone];
  return (
    <View className={cn('self-start rounded-full px-2.5 py-0.5', classes.split(' ')[0])}>
      <Text className={cn('font-sans-medium text-xs', classes.split(' ')[1])}>{children}</Text>
    </View>
  );
}
