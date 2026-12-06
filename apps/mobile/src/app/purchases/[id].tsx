import { router, Stack, useLocalSearchParams } from 'expo-router';
import { Alert, View } from 'react-native';

import { Badge, ErrorNote, Loading } from '@/components/feedback';
import { ListGroup, ListRow } from '@/components/list-group';
import { Price } from '@/components/price';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useDeletePurchase, usePurchase, type PurchaseItem } from '@/features/purchases/api';
import { formatCnpj, formatDateTime, formatQuantity, titleCase } from '@/lib/format';

export default function PurchaseDetailScreen() {
  const { id, imported } = useLocalSearchParams<{ id: string; imported?: string }>();
  const purchase = usePurchase(id ?? null);
  const deletePurchase = useDeletePurchase();

  function confirmDelete() {
    if (!purchase.data) return;
    Alert.alert(
      'Apagar compra',
      'A compra sai do seu histórico. Os preços já coletados continuam anônimos no catálogo.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: () =>
            deletePurchase
              .mutateAsync({ id: purchase.data!.id, document_path: purchase.data!.document_path })
              .then(() => router.replace('/purchases'))
              .catch(() => {}),
        },
      ]
    );
  }

  const store = purchase.data?.stores;
  const storeName = store ? titleCase(store.trade_name ?? store.legal_name) : 'Compra';

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: storeName, headerBackTitle: 'Voltar' }} />
      <Screen topInset={false}>
        {purchase.isPending ? <Loading /> : null}
        {purchase.error ? (
          <ErrorNote error={purchase.error} onRetry={() => purchase.refetch()} />
        ) : null}
        {purchase.data ? (
          <>
            {imported === 'new' ? <Badge tone="primary">Compra salva</Badge> : null}
            {imported === 'existing' ? (
              <Badge tone="neutral">Esta nota já estava registrada</Badge>
            ) : null}

            <View className="gap-1">
              <Text className="text-sm text-muted-foreground">
                {formatDateTime(purchase.data.issued_at)}
              </Text>
              {store ? (
                <Text className="text-sm text-muted-foreground">
                  {[
                    store.street,
                    store.number,
                    store.neighborhood,
                    store.city ? titleCase(store.city) : null,
                    store.uf,
                  ]
                    .filter(Boolean)
                    .join(', ') || `CNPJ ${formatCnpj(store.cnpj)}`}
                </Text>
              ) : null}
            </View>

            <View className="flex-row items-end justify-between rounded-xl border border-border bg-card p-4">
              <View className="gap-0.5">
                <Text className="text-sm text-muted-foreground">Total pago</Text>
                <Text className="text-xs text-muted-foreground">
                  {purchase.data.items_count} {purchase.data.items_count === 1 ? 'item' : 'itens'}
                  {purchase.data.discount_amount > 0
                    ? ` · desconto de R$ ${purchase.data.discount_amount.toFixed(2).replace('.', ',')}`
                    : ''}
                </Text>
              </View>
              <Price value={purchase.data.total_amount} size="lg" />
            </View>

            <ListGroup title="Itens">
              {purchase.data.invoice_items.map((item) => (
                <PurchaseItemRow key={item.id} item={item} />
              ))}
            </ListGroup>

            <View className="gap-2">
              <Text className="text-xs text-muted-foreground">Chave de acesso</Text>
              <Text className="text-xs text-muted-foreground" selectable>
                {purchase.data.access_key.match(/.{4}/g)?.join(' ')}
              </Text>
            </View>

            <Button
              variant="outline"
              className="self-start"
              onPress={confirmDelete}
              disabled={deletePurchase.isPending}>
              <Text>Apagar compra</Text>
            </Button>
            {deletePurchase.error ? <ErrorNote error={deletePurchase.error} /> : null}
          </>
        ) : null}
      </Screen>
    </>
  );
}

function PurchaseItemRow({ item }: { item: PurchaseItem }) {
  const unitLabel = item.unit_price_source === 'DERIVED' ? 'un. (calculado)' : 'un.';
  return (
    <ListRow
      label={titleCase(item.products?.name ?? item.description)}
      detail={`${formatQuantity(item.quantity, item.unit)} × R$ ${item.unit_price.toFixed(2).replace('.', ',')} ${unitLabel}`}
      right={<Price value={item.total_amount} size="sm" />}
      onPress={
        item.product_id
          ? () => router.push({ pathname: '/products/[id]', params: { id: item.product_id! } })
          : undefined
      }
    />
  );
}
