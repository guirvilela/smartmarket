import { router } from 'expo-router';
import * as React from 'react';
import { FlatList, Pressable, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BarChart } from '@/components/bar-chart';
import { Badge, EmptyState, ErrorNote, Loading } from '@/components/feedback';
import { Price } from '@/components/price';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useAuthSession } from '@/features/auth/auth-session';
import { useCurrentHousehold } from '@/features/households/api';
import { usePurchases, type PurchaseListEntry } from '@/features/purchases/api';
import {
  monthlySpending,
  purchasesInScope,
  spendingByStore,
  windowStart,
  type Scope,
} from '@/features/purchases/spending';
import { presentStoreName, storeDisplayName } from '@/features/stores/naming';
import {
  formatCurrency,
  formatCurrencyCompact,
  formatDate,
  monthName,
  titleCase,
} from '@/lib/format';
import { ENTRANCE_STAGGER_MS, usePressScale } from '@/lib/motion';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

const CHART_MONTHS = 6;
const SCOPE_OPTIONS: { value: Scope; label: string }[] = [
  { value: 'FAMILY', label: 'Família' },
  { value: 'PERSONAL', label: 'Pessoal' },
];

export default function PurchasesScreen() {
  const insets = useSafeAreaInsets();
  const { user } = useAuthSession();
  const { household } = useCurrentHousehold();
  const purchases = usePurchases(household?.id ?? null, 200);
  const [scope, setScope] = React.useState<Scope>('FAMILY');

  // "Família" is what everyone in the household sees; "Pessoal" is what only this person imported as
  // private. The database already hides other people's personal purchases, so this is a view filter.
  const visible = React.useMemo(
    () => purchasesInScope(purchases.data ?? [], scope, user?.id ?? null),
    [purchases.data, scope, user?.id]
  );
  const months = React.useMemo(() => monthlySpending(visible, CHART_MONTHS), [visible]);
  const byStore = React.useMemo(
    () => spendingByStore(visible, windowStart(CHART_MONTHS)),
    [visible]
  );
  const currentMonth = months[months.length - 1];
  // The chart always separates the two destinations: family bars never include personal purchases,
  // and the personal series only exists when this person has private purchases.
  const familyMonths = React.useMemo(
    () =>
      monthlySpending(
        purchasesInScope(purchases.data ?? [], 'FAMILY', user?.id ?? null),
        CHART_MONTHS
      ),
    [purchases.data, user?.id]
  );
  const personalMonths = React.useMemo(
    () =>
      monthlySpending(
        purchasesInScope(purchases.data ?? [], 'PERSONAL', user?.id ?? null),
        CHART_MONTHS
      ),
    [purchases.data, user?.id]
  );
  const hasPersonal = personalMonths.some((month) => month.total > 0);
  const hasSpending = familyMonths.some((month) => month.total > 0) || hasPersonal;

  const header = (
    <View className="gap-6 pb-4">
      <View className="gap-1">
        <Text className="font-sans-bold text-3xl tracking-tight text-foreground">Histórico</Text>
        <Text className="text-muted-foreground">
          Notas importadas pela família, da mais recente para a mais antiga.
        </Text>
      </View>

      <Segmented options={SCOPE_OPTIONS} value={scope} onChange={setScope} />

      {household && currentMonth ? (
        <View className="flex-row items-end justify-between rounded-xl border border-border bg-card p-4">
          <View className="gap-0.5">
            <Text className="text-sm text-muted-foreground">Gasto em {monthName()}</Text>
            <Text className="text-xs text-muted-foreground">
              {currentMonth.purchases > 0
                ? `${currentMonth.purchases} ${currentMonth.purchases === 1 ? 'compra' : 'compras'} · ${scope === 'FAMILY' ? household.name : 'só suas'}`
                : scope === 'FAMILY'
                  ? household.name
                  : 'Nenhuma compra pessoal este mês'}
            </Text>
          </View>
          <Price value={currentMonth.total} size="lg" />
        </View>
      ) : null}

      {hasSpending ? (
        <View className="gap-3 rounded-xl border border-border bg-card p-4">
          <View className="gap-0.5">
            <Text className="font-sans-semibold text-base text-foreground">Gastos por mês</Text>
            <Text className="text-xs text-muted-foreground">Últimos {CHART_MONTHS} meses</Text>
          </View>
          <BarChart
            accessibilityLabel={familyMonths
              .map(
                (month, index) =>
                  `${month.label}: família ${formatCurrency(month.total)}${hasPersonal ? `, pessoal ${formatCurrency(personalMonths[index]?.total ?? 0)}` : ''}`
              )
              .join('; ')}
            series={
              hasPersonal
                ? [
                    {
                      key: 'family',
                      label: 'Família',
                      highlightedClassName: 'bg-primary',
                      className: 'bg-primary/30',
                    },
                    {
                      key: 'personal',
                      label: 'Pessoal (só você)',
                      highlightedClassName: 'bg-foreground/70',
                      className: 'bg-foreground/25',
                    },
                  ]
                : undefined
            }
            bars={familyMonths.map((month, index) => ({
              key: month.key,
              label: month.label,
              values: hasPersonal
                ? [month.total, personalMonths[index]?.total ?? 0]
                : [month.total],
              valueLabel: formatCurrencyCompact(month.total),
              highlighted: month.current,
            }))}
          />
          {hasPersonal && currentMonth ? (
            <Text className="text-xs text-muted-foreground">
              Em {monthName()}: família{' '}
              {formatCurrency(familyMonths[familyMonths.length - 1]?.total ?? 0)} · pessoal{' '}
              {formatCurrency(personalMonths[personalMonths.length - 1]?.total ?? 0)}
            </Text>
          ) : null}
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
                  <Text
                    className="flex-1 font-sans-medium text-sm text-foreground"
                    numberOfLines={1}>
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
      {visible.length > 0 ? (
        <Text className="px-1 font-sans-semibold text-lg text-foreground">
          {scope === 'FAMILY' ? 'Compras da família' : 'Suas compras pessoais'}
        </Text>
      ) : null}
    </View>
  );

  return (
    <Screen scroll={false} className="px-0">
      <FlatList
        data={visible}
        keyExtractor={(item) => item.id}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingBottom: insets.bottom + 24,
          gap: 10,
        }}
        ListHeaderComponent={header}
        renderItem={({ item, index }) => <PurchaseCard purchase={item} index={index} />}
        refreshing={purchases.isRefetching}
        onRefresh={() => purchases.refetch()}
        ListEmptyComponent={
          purchases.data ? (
            <EmptyState
              title={scope === 'FAMILY' ? 'Nenhuma compra ainda.' : 'Nenhuma compra pessoal.'}
              description={
                scope === 'FAMILY'
                  ? 'Escaneie o QR Code do cupom fiscal para registrar a primeira.'
                  : 'Ao salvar uma nota, escolha "Só minha" para ela aparecer aqui e ficar fora do histórico da família.'
              }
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

function PurchaseCard({ purchase, index }: { purchase: PurchaseListEntry; index: number }) {
  const storeName = storeDisplayName(purchase.stores);
  const place = purchase.stores?.city ? ` · ${titleCase(purchase.stores.city)}` : '';
  const press = usePressScale({ haptic: true });
  return (
    <AnimatedPressable
      entering={FadeInDown.delay(Math.min(index, 6) * ENTRANCE_STAGGER_MS).duration(220)}
      style={press.style}
      onPressIn={press.onPressIn}
      onPressOut={press.onPressOut}
      onPress={() => router.push({ pathname: '/purchases/[id]', params: { id: purchase.id } })}
      className="flex-row items-center gap-4 rounded-xl border border-border bg-card p-4 active:bg-accent"
      accessibilityRole="button">
      <View className="flex-1 gap-0.5">
        <View className="flex-row items-center gap-2">
          <Text className="font-sans-semibold text-base text-foreground">{storeName}</Text>
          {purchase.visibility === 'PERSONAL' ? <Badge tone="neutral">pessoal</Badge> : null}
        </View>
        <Text className="text-sm text-muted-foreground">
          {formatDate(purchase.issued_at, 'weekday')}
          {place}
        </Text>
        <Text className="text-sm text-muted-foreground">
          {purchase.items_count} {purchase.items_count === 1 ? 'item' : 'itens'}
        </Text>
      </View>
      <Price value={purchase.total_amount} size="md" />
    </AnimatedPressable>
  );
}
