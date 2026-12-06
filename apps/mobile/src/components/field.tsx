import * as React from 'react';
import { View, type TextInputProps } from 'react-native';

import { Input } from '@/components/ui/input';
import { Text } from '@/components/ui/text';

interface FieldProps extends TextInputProps {
  label: string;
  hint?: string;
  error?: string | null;
  ref?: React.ComponentProps<typeof Input>['ref'];
}

/** Labelled text input with optional hint and inline validation message. */
export function Field({ label, hint, error, ref, ...props }: FieldProps) {
  return (
    <View className="gap-1.5">
      <Text className="font-sans-medium text-sm text-foreground">{label}</Text>
      <Input
        ref={ref}
        className={error ? 'border-destructive' : undefined}
        accessibilityLabel={label}
        {...props}
      />
      {error ? (
        <Text className="text-xs text-destructive">{error}</Text>
      ) : hint ? (
        <Text className="text-xs text-muted-foreground">{hint}</Text>
      ) : null}
    </View>
  );
}
