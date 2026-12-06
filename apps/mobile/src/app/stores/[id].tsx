import { router, Stack, useLocalSearchParams } from 'expo-router';
import { PlusIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';

import { Badge, EmptyState, ErrorNote, Loading } from '@/components/feedback';
import { Field } from '@/components/field';
import { ListGroup, ListRow } from '@/components/list-group';
import { Price } from '@/components/price';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useCurrentHousehold } from '@/features/households/api';
import {
  useAddListItem,
  useCreateShoppingList,
  useRemoveListItem,
  useShoppingList,
  useShoppingLists,
} from '@/features/lists/api';
import { priceListAtStore } from '@/features/lists/store-pricing';
import { useStore, useStorePrices } from '@/features/stores/api';
import { formatCnpj, formatCurrency, formatDate, formatQuantity, titleCase } from '@/lib/format';
import type { ProductLatestStorePriceRow } from '@/lib/supabase/types';
import { cn } from '@/lib/utils';

/**
 * One supermarket: the active list priced with its latest prices, plus everything else seen there so the
 * list can be built from this screen.
 */
export default function StoreScreen() {
  const { id, list: listParam } = useLocalSearchParams<{ id: string; list?: string }>();
  const storeId = id ?? null;
  const { household } = useCurrentHousehold();
  const store = useStore(storeId);
  const prices = useStorePrices(storeId);
  const lists = useShoppingLists(household?.id ?? null);
  const listId = listParam && listParam.length > 0 ? listParam : (lists.data?.[0]?.id ?? null);
  const list = useShoppingList(listId);
  const createList = useCreateShoppingList(household?.id ?? null);
  const [search, setSearch] = React.useState('');

  const items = React.useMemo(() => list.data?.shopping_list_items ?? [], [list.data]);
  const pricing = React.useMemo(
    () => priceListAtStore(items, prices.data ?? []),
    [items, prices.data]
  );
  const inList = React.useMemo(
    () => new Set(items.map((item) => item.product_id).filter((v): v is string => v !== null)),
    [items]
  );
  const normalizedSearch = search
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
  const available = React.useMemo(
    () =>
      (prices.data ?? [])
        .filter((row) => !inList.has(row.product_id))
        .filter(
          (row) =>
            normalizedSearch.length === 0 ||
            row.product_name.toUpperCase().includes(normalizedSearch)
        )
        .slice(0, normalizedSearch.length > 0 ? 30 : 12),
    [prices.data, inList, normalizedSearch]
  );

  const storeName = store.data
    ? titleCase(store.data.trade_name ?? store.data.legal_name)
    : 'Supermercado';

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: storeName, headerBackTitle: 'Início' }} />
      <Screen topInset={false}>
        {store.isPending || prices.isPending ? <Loading /> : null}
        {store.error ? <ErrorNote error={store.error} onRetry={() => store.refetch()} /> : null}
        {prices.error ? <ErrorNote error={prices.error} onRetry={() => prices.refetch()} /> : null}

        {store.data ? (
          <Text className="text-sm text-muted-foreground">
            {[
              store.data.street,
              store.data.number,
              store.data.neighborhood,
              store.data.city ? titleCase(store.data.city) : null,
              store.data.uf,
            ]
              .filter(Boolean)
              .join(', ') || `CNPJ ${formatCnpj(store.data.cnpj)}`}
            {prices.data
              ? ` · ${prices.data.length} ${prices.data.length === 1 ? 'produto com preço' : 'produtos com preço'}`
              : ''}
          </Text>
        ) : null}

        {listId && list.data ? (
          <View className="gap-3">
            <View className="flex-row items-end justify-between rounded-xl border border-border bg-card p-4">
              <View className="gap-0.5">
                <Text className="text-sm text-muted-foreground">
                  {list.data.name} neste mercado
                </Text>
                <Text className="text-xs text-muted-foreground">
                  {pricing.covered} de {items.length} {items.length === 1 ? 'item' : 'itens'} com
                  preço
                  {pricing.missing > 0 ? ` · faltam ${pricing.missing}` : ''}
                </Text>
              </View>
              <Price value={pricing.subtotal} size="lg" />
            </View>
            {items.length > 0 ? (
              <ListGroup>
                {pricing.items.map(({ item, price, subtotal }) => (
                  <ListRow
                    key={item.id}
                    label={titleCase(item.description)}
                    detail={
                      price
                        ? `${formatQuantity(item.quantity, item.unit ?? price.unit)} × ${formatCurrency(price.unit_price)} · visto em ${formatDate(price.observed_at)}`
                        : item.product_id
                          ? 'Sem preço neste mercado'
                          : 'Fora do catálogo: sem preço em lugar nenhum'
                    }
                    right={
                      subtotal !== null ? (
                        <Price value={subtotal} size="sm" />
                      ) : (
                        <RemoveButton listId={listId} itemId={item.id} />
                      )
                    }
                    onPress={
                      item.product_id
                        ? () =>
                            router.push({
                              pathname: '/products/[id]',
                              params: { id: item.product_id! },
                            })
                        : undefined
                    }
                  />
                ))}
              </ListGroup>
            ) : (
              <Text className="text-sm text-muted-foreground">
                A lista está vazia. Adicione produtos abaixo.
              </Text>
            )}
          </View>
        ) : null}

        {lists.data && lists.data.length === 0 ? (
          <EmptyState
            title="Você ainda não tem uma lista."
            description="Crie uma para somar os preços deste mercado e comparar com os outros."
            action={
              <Button
                onPress={() => createList.mutateAsync('Minha lista')}
                disabled={createList.isPending}>
                <Text>Criar minha lista</Text>
              </Button>
            }
          />
        ) : null}

        <View className="gap-3">
          <Text className="px-1 font-sans-semibold text-lg text-foreground">
            Produtos deste mercado
          </Text>
          <Field
            label="Buscar"
            value={search}
            onChangeText={setSearch}
            placeholder="Arroz, café, leite…"
          />
          {prices.data && prices.data.length === 0 ? (
            <EmptyState
              title="Nenhum preço registrado aqui."
              description="Escaneie uma nota deste mercado para começar."
            />
          ) : null}
          {available.length > 0 ? (
            <ListGroup>
              {available.map((row) => (
                <AvailableProductRow
                  key={row.product_id}
                  row={row}
                  listId={listId}
                  canAdd={listId !== null}
                />
              ))}
            </ListGroup>
          ) : prices.data && prices.data.length > 0 && normalizedSearch.length > 0 ? (
            <Text className="text-sm text-muted-foreground">
              Nenhum produto deste mercado combina com a busca.
            </Text>
          ) : null}
        </View>
      </Screen>
    </>
  );
}

function AvailableProductRow({
  row,
  listId,
  canAdd,
}: {
  row: ProductLatestStorePriceRow;
  listId: string | null;
  canAdd: boolean;
}) {
  const addItem = useAddListItem(listId ?? '');
  return (
    <ListRow
      label={titleCase(row.product_name)}
      detail={`${formatCurrency(row.unit_price)} por ${row.unit.toLowerCase()} · ${formatDate(row.observed_at)}`}
      onPress={() => router.push({ pathname: '/products/[id]', params: { id: row.product_id } })}
      right={
        canAdd ? (
          <Pressable
            onPress={() =>
              addItem.mutate({
                description: row.product_name,
                productId: row.product_id,
                quantity: 1,
                unit: row.unit,
              })
            }
            disabled={addItem.isPending}
            accessibilityRole="button"
            accessibilityLabel={`Adicionar ${titleCase(row.product_name)} à lista`}
            className={cn(
              'size-9 items-center justify-center rounded-full bg-primary/10 active:bg-primary/20',
              addItem.isPending && 'opacity-50'
            )}>
            <Icon as={PlusIcon} size={18} className="text-primary" />
          </Pressable>
        ) : null
      }
    />
  );
}

function RemoveButton({ listId, itemId }: { listId: string; itemId: string }) {
  const removeItem = useRemoveListItem(listId);
  return (
    <Pressable
      onPress={() => removeItem.mutate(itemId)}
      accessibilityRole="button"
      accessibilityLabel="Remover da lista"
      className="px-2 py-1">
      <Badge tone="neutral">remover</Badge>
    </Pressable>
  );
}
