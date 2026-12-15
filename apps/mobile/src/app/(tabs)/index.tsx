import { router } from 'expo-router';
import { ChevronRightIcon, StoreIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { Badge, EmptyState, ErrorNote, Loading } from '@/components/feedback';
import { Price } from '@/components/price';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useCurrentHousehold, useProfile } from '@/features/households/api';
import {
  useCompareShoppingList,
  useCreateShoppingList,
  useShoppingList,
  useShoppingLists,
} from '@/features/lists/api';
import {
  coverageLabel,
  differenceFromReference,
  summarizeComparison,
} from '@/features/lists/comparison';
import { formatStoreAddress, presentStoreName } from '@/features/stores/naming';
import { useHouseholdStores, type HouseholdStore } from '@/features/stores/api';
import { formatCurrency, formatDate } from '@/lib/format';
import { ENTRANCE_STAGGER_MS, usePressScale } from '@/lib/motion';
import type { CompareShoppingListRow } from '@/lib/supabase/types';
import { cn } from '@/lib/utils';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/**
 * Home: the active shopping list priced at every known supermarket. Stores that have the whole list
 * are ranked by total; stores missing items are shown apart and never called cheaper.
 */
export default function HomeScreen() {
  const profile = useProfile();
  const {
    household,
    isPending: householdPending,
    error: householdError,
    refetch,
  } = useCurrentHousehold();
  const lists = useShoppingLists(household?.id ?? null);
  const [selectedListId, setSelectedListId] = React.useState<string | null>(null);
  const activeListId =
    selectedListId && lists.data?.some((l) => l.id === selectedListId)
      ? selectedListId
      : (lists.data?.[0]?.id ?? null);
  const list = useShoppingList(activeListId);
  const items = list.data?.shopping_list_items ?? [];
  const linkedItems = items.filter((item) => item.product_id !== null).length;
  const comparison = useCompareShoppingList(activeListId, linkedItems > 0);
  const stores = useHouseholdStores(household?.id ?? null);
  const createList = useCreateShoppingList(household?.id ?? null);

  const summary = React.useMemo(
    () => summarizeComparison(comparison.data ?? []),
    [comparison.data]
  );

  async function createFirstList() {
    const created = await createList.mutateAsync('Minha lista');
    router.push({ pathname: '/lists/[id]', params: { id: created.id } });
  }

  return (
    <Screen>
      <View className="gap-1">
        <Text className="text-base text-muted-foreground">{greetingFor(new Date())}</Text>
        <Text className="font-sans-bold text-3xl tracking-tight text-foreground">
          {profile.data?.display_name ?? 'Smart Compras'}
        </Text>
      </View>

      {householdError ? <ErrorNote error={householdError} onRetry={() => refetch()} /> : null}
      {householdPending || lists.isPending ? <Loading /> : null}

      {lists.data && lists.data.length === 0 ? (
        <EmptyState
          title="Comece pela sua lista."
          description="Monte a lista de compras e o app mostra quanto ela custa em cada supermercado, com base nas notas escaneadas pela comunidade."
          action={
            <Button onPress={createFirstList} disabled={createList.isPending}>
              <Text>Criar minha lista</Text>
            </Button>
          }
        />
      ) : null}

      {lists.data && lists.data.length > 0 ? (
        <>
          <View className="gap-3">
            <View className="flex-row items-center justify-between">
              <Text className="font-sans-semibold text-lg text-foreground">
                Comparação de preços
              </Text>
              <Button
                variant="link"
                size="sm"
                className="px-0"
                onPress={() =>
                  activeListId &&
                  router.push({ pathname: '/lists/[id]', params: { id: activeListId } })
                }>
                <Text>Editar lista</Text>
              </Button>
            </View>
            {lists.data.length > 1 ? (
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerClassName="gap-2">
                {lists.data.map((entry) => (
                  <Pressable
                    key={entry.id}
                    onPress={() => setSelectedListId(entry.id)}
                    className={cn(
                      'rounded-full border px-3 py-1.5',
                      entry.id === activeListId
                        ? 'border-primary bg-primary/10'
                        : 'border-border bg-card'
                    )}
                    accessibilityRole="button">
                    <Text
                      className={cn(
                        'font-sans-medium text-sm',
                        entry.id === activeListId ? 'text-primary' : 'text-foreground'
                      )}>
                      {entry.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            ) : null}
          </View>

          {items.length === 0 ? (
            <EmptyState
              title="A lista está vazia."
              description="Adicione produtos pela busca do catálogo ou abra um supermercado abaixo e monte a lista com os preços dele."
              action={
                <Button
                  onPress={() =>
                    activeListId &&
                    router.push({ pathname: '/lists/[id]', params: { id: activeListId } })
                  }>
                  <Text>Adicionar produtos</Text>
                </Button>
              }
            />
          ) : null}

          {items.length > 0 && linkedItems === 0 ? (
            <EmptyState
              title="Nenhum item do catálogo."
              description="Itens digitados como texto livre não têm preço. Troque-os por produtos do catálogo para comparar."
            />
          ) : null}

          {comparison.isFetching && !comparison.data ? (
            <Loading label="Comparando supermercados…" />
          ) : null}
          {comparison.error ? (
            <ErrorNote error={comparison.error} onRetry={() => comparison.refetch()} />
          ) : null}

          {summary.best ? (
            <View className="gap-1 rounded-xl bg-primary/10 p-4">
              <Text className="text-sm text-primary">Economia potencial</Text>
              {summary.savings !== null ? (
                <View className="flex-row items-end justify-between">
                  <Price value={summary.savings} size="lg" tone="primary" />
                  <Text className="pb-1 text-sm text-primary">
                    ≈ {summary.savingsPercent?.toFixed(1).replace('.', ',')}% mais barato
                  </Text>
                </View>
              ) : (
                <Text className="text-sm text-foreground">
                  Só {presentStoreName(summary.best.store_name)} tem a lista completa; sem outro mercado
                  para comparar ainda.
                </Text>
              )}
              {summary.reference ? (
                <Text className="text-xs text-muted-foreground">
                  {presentStoreName(summary.best.store_name)} (
                  {formatCurrency(summary.best.estimated_total)}) contra{' '}
                  {presentStoreName(summary.reference.store_name)} (
                  {formatCurrency(summary.reference.estimated_total)}).
                </Text>
              ) : null}
            </View>
          ) : null}

          {summary.complete.map((row, index) => (
            <StoreCard
              key={row.store_id}
              row={row}
              listId={activeListId}
              best={index === 0 && summary.complete.length > 1}
              reference={summary.reference}
              index={index}
            />
          ))}

          {summary.partial.length > 0 ? (
            <View className="gap-2">
              <Text className="px-1 text-sm text-muted-foreground">
                Sem todos os itens (não entram no &ldquo;mais barato&rdquo;)
              </Text>
              {summary.partial.map((row, index) => (
                <StoreCard
                  key={row.store_id}
                  row={row}
                  listId={activeListId}
                  best={false}
                  reference={null}
                  index={summary.complete.length + index}
                />
              ))}
            </View>
          ) : null}

          {comparison.data && comparison.data.length === 0 && linkedItems > 0 ? (
            <EmptyState
              title="Ainda sem preços para esta lista."
              description="Os preços vêm das notas escaneadas. Escaneie suas compras; cada nota alimenta a comparação para toda a comunidade."
              action={
                <Button onPress={() => router.push('/scanner')}>
                  <Text>Escanear nota</Text>
                </Button>
              }
            />
          ) : null}
        </>
      ) : null}

      {stores.data && stores.data.length > 0 ? (
        <View className="gap-2">
          <Text className="px-1 font-sans-semibold text-lg text-foreground">Supermercados</Text>
          <View className="overflow-hidden rounded-xl border border-border bg-card">
            {stores.data.map((store, index) => (
              <StoreListRow
                key={store.store_id}
                store={store}
                listId={activeListId}
                index={index}
                divider={index > 0}
              />
            ))}
          </View>
        </View>
      ) : null}
    </Screen>
  );
}

function StoreListRow({
  store,
  listId,
  index,
  divider,
}: {
  store: HouseholdStore;
  listId: string | null;
  index: number;
  divider: boolean;
}) {
  const press = usePressScale({ haptic: true });
  const address = formatStoreAddress({
    street: store.store_street,
    number: store.store_number,
    neighborhood: store.store_neighborhood,
    city: store.store_city,
    uf: store.store_uf,
  });
  return (
    <AnimatedPressable
      entering={FadeInDown.delay(index * ENTRANCE_STAGGER_MS).duration(220)}
      style={press.style}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      onPress={() =>
        router.push({
          pathname: '/stores/[id]',
          params: { id: store.store_id, list: listId ?? '' },
        })
      }
      className={cn(
        'flex-row items-center gap-3 px-4 py-3 active:bg-accent',
        divider && 'border-t border-border'
      )}
      accessibilityRole="button">
      <View className="size-10 items-center justify-center rounded-full bg-primary/10">
        <Icon as={StoreIcon} size={18} className="text-primary" strokeWidth={1.75} />
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="font-sans-medium text-foreground">
          {presentStoreName(store.store_name)}
        </Text>
        {address ? <Text className="text-sm text-muted-foreground">{address}</Text> : null}
        <Text className="text-xs text-muted-foreground">
          {[
            `${store.priced_products} ${store.priced_products === 1 ? 'produto com preço' : 'produtos com preço'}`,
            store.purchases > 0 && store.last_purchase_at
              ? `última compra em ${formatDate(store.last_purchase_at)}`
              : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        </Text>
      </View>
      <Icon as={ChevronRightIcon} size={18} className="text-muted-foreground" />
    </AnimatedPressable>
  );
}

function StoreCard({
  row,
  listId,
  best,
  reference,
  index,
}: {
  row: CompareShoppingListRow;
  listId: string | null;
  best: boolean;
  reference: CompareShoppingListRow | null;
  index: number;
}) {
  const difference = differenceFromReference(row, reference);
  const press = usePressScale({ haptic: true });
  return (
    <AnimatedPressable
      entering={FadeInDown.delay(index * ENTRANCE_STAGGER_MS).duration(220)}
      style={press.style}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      onPress={() =>
        router.push({ pathname: '/stores/[id]', params: { id: row.store_id, list: listId ?? '' } })
      }
      className={cn(
        'gap-3 rounded-xl border bg-card p-4 active:bg-accent',
        best ? 'border-primary' : 'border-border'
      )}
      accessibilityRole="button">
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 flex-row items-start gap-3">
          <View className="size-9 items-center justify-center rounded-full bg-primary/10">
            <Icon as={StoreIcon} size={16} className="text-primary" strokeWidth={1.75} />
          </View>
          <View className="flex-1 gap-1">
            {best ? <Badge tone="primary">Mais barato</Badge> : null}
            <Text className="font-sans-semibold text-base text-foreground">
              {presentStoreName(row.store_name)}
            </Text>
            <Text className="text-sm text-muted-foreground">
              {coverageLabel(row.covered_items, row.total_items)}
            </Text>
          </View>
        </View>
        <View className="items-end gap-1">
          <Price value={row.estimated_total} size="md" tone={best ? 'primary' : 'default'} />
          {difference !== null && difference !== 0 ? (
            <Badge
              tone={
                difference < 0 ? 'primary' : 'destructive'
              }>{`${difference < 0 ? '↓' : '↑'} ${Math.abs(difference).toFixed(1).replace('.', ',')}%`}</Badge>
          ) : null}
        </View>
      </View>
      <View className="flex-row items-center justify-end gap-1">
        <Text className="font-sans-medium text-sm text-primary">Ver preços</Text>
        <Icon as={ChevronRightIcon} size={16} className="text-primary" />
      </View>
    </AnimatedPressable>
  );
}

function greetingFor(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}
