import { router } from 'expo-router';
import * as React from 'react';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarChart } from '@/components/bar-chart';
import { EmptyState, ErrorNote, Loading } from '@/components/feedback';
import { Price } from '@/components/price';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useCurrentHousehold, useHouseholdSummary } from '@/features/households/api';
import { usePurchases, type PurchaseListEntry } from '@/features/purchases/api';
import { monthlySpending, spendingByStore, windowStart } from '@/features/purchases/spending';
import { presentStoreName, storeDisplayName } from '@/features/stores/naming';
import { formatCurrency, formatCurrencyCompact, formatDate, monthName, titleCase } from '@/lib/format';

const CHART_MONTHS = 6;

export default function PurchasesScreen() {
  const insets = useSafeAreaInsets();
  const { household } = useCurrentHousehold();
  const purchases = usePurchases(household?.id ?? null, 200);
  const summary = useHouseholdSummary(household?.id ?? null);

  const months = React.useMemo(
    () => monthlySpending(purchases.data ?? [], CHART_MONTHS),
    [purchases.data]
  );
  const byStore = React.useMemo(
    () => spendingByStore(purchases.data ?? [], windowStart(CHART_MONTHS)),
    [purchases.data]
  );
  const hasSpending = months.some((month) => month.total > 0);

  const header = (
    <View className="gap-6 pb-4">
      <View className="gap-1">
        <Text className="font-sans-bold text-3xl tracking-tight text-foreground">Histórico</Text>
        <Text className="text-muted-foreground">
          Notas importadas pela família, da mais recente para a mais antiga.
        </Text>
      </View>

      {household ? (
        <View className="flex-row items-end justify-between rounded-xl border border-border bg-card p-4">
          <View className="gap-0.5">
            <Text className="text-sm text-muted-foreground">Gasto em {monthName()}</Text>
            <Text className="text-xs text-muted-foreground">
              {summary.data?.month_invoices
                ? `${summary.data.month_invoices} ${summary.data.month_invoices === 1 ? 'compra' : 'compras'} · ${household.name}`
                : household.name}
            </Text>
          </View>
          <Price value={summary.data?.month_total ?? 0} size="lg" />
        </View>
      ) : null}

      {hasSpending ? (
        <View className="gap-3 rounded-xl border border-border bg-card p-4">
          <View className="gap-0.5">
            <Text className="font-sans-semibold text-base text-foreground">Gastos por mês</Text>
            <Text className="text-xs text-muted-foreground">Últimos {CHART_MONTHS} meses</Text>
          </View>
          <BarChart
            accessibilityLabel={months
              .map((month) => `${month.label}: ${formatCurrency(month.total)}`)
              .join(', ')}
            bars={months.map((month) => ({
              key: month.key,
              label: month.label,
              value: month.total,
              valueLabel: formatCurrencyCompact(month.total),
              highlighted: month.current,
            }))}
          />
        </View>
      ) : null}

      {byStore.length > 0 ? (
        <View className="gap-3 rounded-xl border border-border bg-card p-4">
          <View className="gap-0.5">
            <Text className="font-sans-semibold text-base text-foreground">Por supermercado</Text>
            <Text className="text-xs text-muted-foreground">Últimos {CHART_MONTHS} meses</Text>
          </View>
          <View className="gap-3">
            {byStore.map((store) => (
              <Pressable
                key={store.storeId}
                onPress={() =>
                  router.push({ pathname: '/stores/[id]', params: { id: store.storeId } })
                }
                accessibilityRole="button"
                className="gap-1.5">
                <View className="flex-row items-baseline justify-between gap-3">
                  <Text className="flex-1 font-sans-medium text-sm text-foreground" numberOfLines={1}>
                    {presentStoreName(store.storeName)}
                  </Text>
                  <Text
                    className="text-sm text-muted-foreground"
                    style={{ fontVariant: ['tabular-nums'] }}>
                    {formatCurrency(store.total)} · {Math.round(store.share * 100)}%
                  </Text>
                </View>
                <View className="h-1.5 overflow-hidden rounded-full bg-border">
                  <View
                    className="h-full rounded-full bg-primary"
                    style={{ width: `${Math.max(store.share * 100, 2)}%` }}
                  />
                </View>
                <Text className="text-xs text-muted-foreground">
                  {store.purchases} {store.purchases === 1 ? 'compra' : 'compras'}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {purchases.isPending ? <Loading /> : null}
      {purchases.error ? (
        <ErrorNote error={purchases.error} onRetry={() => purchases.refetch()} />
      ) : null}
      {purchases.data && purchases.data.length > 0 ? (
        <Text className="px-1 font-sans-semibold text-lg text-foreground">Compras</Text>
      ) : null}
    </View>
  );

  return (
    <Screen scroll={false} className="px-0">
      <FlatList
        data={purchases.data ?? []}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 24,
          gap: 10,
        }}
        ListHeaderComponent={header}
        renderItem={({ item }) => <PurchaseCard purchase={item} />}
        refreshing={purchases.isRefetching}
        onRefresh={() => purchases.refetch()}
        ListEmptyComponent={
          purchases.data ? (
            <EmptyState
              title="Nenhuma compra ainda."
              description="Escaneie o QR Code do cupom fiscal para registrar a primeira."
              action={
                <Button onPress={() => router.push('/scanner')}>
                  <Text>Escanear nota</Text>
                </Button>
              }
            />
          ) : undefined
        }
      />
    </Screen>
  );
}

function PurchaseCard({ purchase }: { purchase: PurchaseListEntry }) {
  const storeName = storeDisplayName(purchase.stores);
  const place = purchase.stores?.city ? ` · ${titleCase(purchase.stores.city)}` : '';
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/purchases/[id]', params: { id: purchase.id } })}
      className="flex-row items-center gap-4 rounded-xl border border-border bg-card p-4 active:bg-accent"
      accessibilityRole="button">
      <View className="flex-1 gap-0.5">
        <Text className="font-sans-semibold text-base text-foreground">{storeName}</Text>
        <Text className="text-sm text-muted-foreground">
          {formatDate(purchase.issued_at, 'weekday')}
          {place}
        </Text>
        <Text className="text-sm text-muted-foreground">
          {purchase.items_count} {purchase.items_count === 1 ? 'item' : 'itens'}
        </Text>
      </View>
      <Price value={purchase.total_amount} size="md" />
    </Pressable>
  );
}
