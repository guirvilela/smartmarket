import { router } from 'expo-router';
import { FlatList, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, ErrorNote, Loading } from '@/components/feedback';
import { Price } from '@/components/price';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useCurrentHousehold, useHouseholdSummary } from '@/features/households/api';
import { usePurchases, type PurchaseListEntry } from '@/features/purchases/api';
import { storeDisplayName } from '@/features/stores/naming';
import { formatDate, monthName, titleCase } from '@/lib/format';

export default function PurchasesScreen() {
  const insets = useSafeAreaInsets();
  const { household } = useCurrentHousehold();
  const purchases = usePurchases(household?.id ?? null, 200);
  const summary = useHouseholdSummary(household?.id ?? null);

  return (
    <Screen scroll={false} className="px-0">
      <View className="gap-3 px-5 pb-4">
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
      </View>
      {/* The screen drops its own horizontal padding for the FlatList, so loose children pad themselves. */}
      {purchases.isPending ? (
        <View className="px-5">
          <Loading />
        </View>
      ) : null}
      {purchases.error ? (
        <View className="px-5">
          <ErrorNote error={purchases.error} onRetry={() => purchases.refetch()} />
        </View>
      ) : null}
      {purchases.data ? (
        <FlatList
          data={purchases.data}
          keyExtractor={(item) => item.id}
          contentContainerStyle={{
            paddingHorizontal: 20,
            paddingBottom: insets.bottom + 24,
            gap: 10,
          }}
          renderItem={({ item }) => <PurchaseCard purchase={item} />}
          refreshing={purchases.isRefetching}
          onRefresh={() => purchases.refetch()}
          ListEmptyComponent={
            <EmptyState
              title="Nenhuma compra ainda."
              description="Escaneie o QR Code do cupom fiscal para registrar a primeira."
              action={
                <Button onPress={() => router.push('/scanner')}>
                  <Text>Escanear nota</Text>
                </Button>
              }
            />
          }
        />
      ) : null}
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
