import { Link, router } from 'expo-router';
import { View } from 'react-native';

import { EmptyState, ErrorNote, Loading } from '@/components/feedback';
import { ListGroup, ListRow } from '@/components/list-group';
import { Price } from '@/components/price';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useCurrentHousehold, useHouseholdSummary, useProfile } from '@/features/households/api';
import { usePurchases } from '@/features/purchases/api';
import { formatDate, monthName, titleCase } from '@/lib/format';

export default function HomeScreen() {
  const profile = useProfile();
  const {
    household,
    isPending: householdPending,
    error: householdError,
    refetch,
  } = useCurrentHousehold();
  const summary = useHouseholdSummary(household?.id ?? null);
  const purchases = usePurchases(household?.id ?? null, 3);

  const greeting = greetingFor(new Date());
  const name = profile.data?.display_name ?? '';

  return (
    <Screen>
      <View className="gap-1">
        <Text className="text-base text-muted-foreground">{greeting}</Text>
        <Text className="font-sans-bold text-3xl tracking-tight text-foreground">
          {name || 'Smart Compras'}
        </Text>
      </View>

      {householdError ? <ErrorNote error={householdError} onRetry={() => refetch()} /> : null}
      {householdPending ? <Loading /> : null}

      {household ? (
        <View className="gap-2 rounded-xl border border-border bg-card p-5">
          <Text className="text-sm text-muted-foreground">Gasto em {monthName()}</Text>
          <Price value={summary.data?.month_total ?? 0} size="xl" />
          <Text className="text-sm text-muted-foreground">
            {summary.data?.month_invoices
              ? `${summary.data.month_invoices} ${summary.data.month_invoices === 1 ? 'compra' : 'compras'} · ${household.name}`
              : `Nenhuma compra registrada em ${monthName()} · ${household.name}`}
          </Text>
        </View>
      ) : null}

      {household && purchases.data && purchases.data.length === 0 ? (
        <EmptyState
          title="Suas compras aparecem aqui."
          description="Escaneie o QR Code impresso no cupom fiscal (NFC-e) para registrar a primeira."
          action={
            <Button onPress={() => router.push('/scan')}>
              <Text>Escanear nota</Text>
            </Button>
          }
        />
      ) : null}

      {purchases.data && purchases.data.length > 0 ? (
        <ListGroup title="Últimas compras">
          {purchases.data.map((purchase) => (
            <ListRow
              key={purchase.id}
              label={titleCase(
                purchase.stores?.trade_name ?? purchase.stores?.legal_name ?? 'Estabelecimento'
              )}
              detail={`${formatDate(purchase.issued_at, 'weekday')} · ${purchase.items_count} ${purchase.items_count === 1 ? 'item' : 'itens'}`}
              right={<Price value={purchase.total_amount} size="sm" />}
              onPress={() =>
                router.push({ pathname: '/purchases/[id]', params: { id: purchase.id } })
              }
            />
          ))}
          <ListRow>
            <Link href="/purchases" asChild>
              <Button variant="link" size="sm" className="self-start px-0">
                <Text>Ver todas as compras</Text>
              </Button>
            </Link>
          </ListRow>
        </ListGroup>
      ) : null}
      {purchases.error ? (
        <ErrorNote error={purchases.error} onRetry={() => purchases.refetch()} />
      ) : null}
    </Screen>
  );
}

function greetingFor(date: Date): string {
  const hour = date.getHours();
  if (hour < 12) return 'Bom dia';
  if (hour < 18) return 'Boa tarde';
  return 'Boa noite';
}
