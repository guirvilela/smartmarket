import { PlusIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { titleCase } from '@/lib/format';
import type { ListSuggestionRow } from '@/lib/supabase/types';
import { cn } from '@/lib/utils';

/**
 * One-tap additions under the list input: products the household already buys or keeps in another list.
 * Each chip adds the product with quantity 1; `excludeIds` hides what the list already has, so a chip never
 * creates a duplicate while the suggestions query is still catching up.
 */
export function SuggestionChips({
  suggestions,
  excludeIds,
  onAdd,
}: {
  suggestions: ListSuggestionRow[];
  excludeIds: ReadonlySet<string>;
  onAdd: (suggestion: ListSuggestionRow) => Promise<unknown>;
}) {
  const [pending, setPending] = React.useState<ReadonlySet<string>>(new Set());
  const visible = suggestions.filter((suggestion) => !excludeIds.has(suggestion.product_id));
  if (visible.length === 0) return null;

  async function add(suggestion: ListSuggestionRow) {
    setPending((current) => new Set(current).add(suggestion.product_id));
    try {
      await onAdd(suggestion);
    } catch {
      // The mutation behind onAdd exposes its error; the screen renders it next to the input.
    } finally {
      setPending((current) => {
        const next = new Set(current);
        next.delete(suggestion.product_id);
        return next;
      });
    }
  }

  return (
    <View className="gap-2 border-t border-border pt-3">
      <Text className="text-xs text-muted-foreground">
        Sugestões: toque para adicionar. Vêm do que a família já comprou ou tem em outras listas.
      </Text>
      <View className="flex-row flex-wrap gap-2">
        {visible.map((suggestion) => {
          const busy = pending.has(suggestion.product_id);
          return (
            <Pressable
              key={suggestion.product_id}
              onPress={() => add(suggestion)}
              disabled={busy}
              accessibilityRole="button"
              accessibilityLabel={`Adicionar ${titleCase(suggestion.product_name)} à lista`}
              className={cn(
                'flex-row items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 active:bg-accent',
                busy && 'opacity-50'
              )}>
              <Icon as={PlusIcon} size={14} className="text-primary" />
              <Text className="font-sans-medium text-sm text-foreground">
                {titleCase(suggestion.product_name)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
