import { router, useLocalSearchParams } from 'expo-router';
import { CheckIcon, Trash2Icon } from 'lucide-react-native';
import * as React from 'react';
import { Alert, Pressable, View } from 'react-native';

import { DetailScreen, HeroHeader } from '@/components/detail-screen';
import { Badge, EmptyState, ErrorNote, Loading } from '@/components/feedback';
import { Field } from '@/components/field';
import { ListGroup, ListRow } from '@/components/list-group';
import { Price } from '@/components/price';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import {
  useAddListItem,
  useCompareShoppingList,
  useDeleteShoppingList,
  useListSuggestions,
  useRemoveListItem,
  useShoppingList,
  useToggleListItem,
} from '@/features/lists/api';
import { coverageLabel } from '@/features/lists/comparison';
import { SuggestionChips } from '@/features/lists/suggestion-chips';
import { presentStoreName } from '@/features/stores/naming';
import { useProductSearch } from '@/features/products/api';
import { formatQuantity, titleCase } from '@/lib/format';
import type { ProductRow } from '@/lib/supabase/types';
import { cn } from '@/lib/utils';

export default function ShoppingListScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const listId = id ?? '';
  const list = useShoppingList(id ?? null);
  const addItem = useAddListItem(listId);
  const toggleItem = useToggleListItem(listId);
  const removeItem = useRemoveListItem(listId);
  const deleteList = useDeleteShoppingList();
  const [comparing, setComparing] = React.useState(false);
  const comparison = useCompareShoppingList(id ?? null, comparing);

  const [term, setTerm] = React.useState('');
  const [quantity, setQuantity] = React.useState('1');
  const [selected, setSelected] = React.useState<ProductRow | null>(null);
  const search = useProductSearch(selected ? '' : term);
  const suggestions = useListSuggestions(id ?? null);

  const items = React.useMemo(() => list.data?.shopping_list_items ?? [], [list.data]);
  const linked = items.filter((item) => item.product_id !== null).length;
  const productIdsInList = React.useMemo(
    () => new Set(items.map((item) => item.product_id).filter((v): v is string => v !== null)),
    [items]
  );

  async function add() {
    const description = selected ? selected.name : term.trim();
    if (description.length === 0) return;
    const parsedQuantity = Number(quantity.replace(',', '.'));
    await addItem.mutateAsync({
      description,
      productId: selected?.id ?? null,
      quantity: parsedQuantity > 0 ? parsedQuantity : 1,
    });
    setTerm('');
    setQuantity('1');
    setSelected(null);
  }

  const typing = selected !== null || term.trim().length > 0;

  function confirmDeleteList() {
    if (!list.data) return;
    Alert.alert(
      'Apagar lista',
      `"${list.data.name}" e seus ${items.length} ${items.length === 1 ? 'item somem' : 'itens somem'} para toda a família. Os preços dos produtos continuam no catálogo.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Apagar',
          style: 'destructive',
          onPress: () =>
            deleteList
              .mutateAsync(list.data!.id)
              .then(() => router.replace('/lists'))
              .catch(() => {}),
        },
      ]
    );
  }

  return (
    <DetailScreen>
      <HeroHeader
        eyebrow={
          list.data?.visibility === 'PERSONAL' ? 'Lista de compras · só sua' : 'Lista de compras'
        }
        title={list.data?.name ?? 'Lista'}>
        {list.data ? (
          <Text className="text-sm text-muted-foreground">
            {items.length === 0
              ? 'Nenhum item ainda'
              : `${items.length} ${items.length === 1 ? 'item' : 'itens'}${
                  linked < items.length ? ` · ${items.length - linked} fora do catálogo` : ''
                }`}
          </Text>
        ) : null}
      </HeroHeader>
      <>
        {list.isPending ? <Loading /> : null}
        {list.error ? <ErrorNote error={list.error} onRetry={() => list.refetch()} /> : null}

        <View className="gap-3 rounded-xl border border-border bg-card p-4">
          <Field
            label="Adicionar item"
            value={selected ? titleCase(selected.name) : term}
            onChangeText={(text) => {
              setSelected(null);
              setTerm(text);
            }}
            placeholder="Arroz, leite, café…"
            hint="Escolha um produto do catálogo para entrar na comparação de preços."
          />
          {!selected && search.data && search.data.length > 0 ? (
            <View className="overflow-hidden rounded-lg border border-border">
              {search.data.map((product, index) => (
                <Pressable
                  key={product.id}
                  onPress={() => setSelected(product)}
                  className={cn(
                    'px-3 py-2.5 active:bg-accent',
                    index > 0 && 'border-t border-border'
                  )}
                  accessibilityRole="button">
                  <Text className="text-foreground">{titleCase(product.name)}</Text>
                </Pressable>
              ))}
            </View>
          ) : null}
          <View className="flex-row items-end gap-2">
            <View className="w-24">
              <Field
                label="Qtd."
                value={quantity}
                onChangeText={setQuantity}
                keyboardType="decimal-pad"
              />
            </View>
            <Button
              className="flex-1"
              onPress={add}
              disabled={(selected === null && term.trim().length === 0) || addItem.isPending}>
              <Text>{selected ? 'Adicionar do catálogo' : 'Adicionar como texto'}</Text>
            </Button>
          </View>
          {addItem.error ? <ErrorNote error={addItem.error} /> : null}
          {!typing && suggestions.data ? (
            <SuggestionChips
              suggestions={suggestions.data}
              excludeIds={productIdsInList}
              onAdd={(suggestion) =>
                addItem.mutateAsync({
                  description: suggestion.product_name,
                  productId: suggestion.product_id,
                  quantity: 1,
                  unit: suggestion.unit,
                })
              }
            />
          ) : null}
        </View>

        {list.data && items.length === 0 ? (
          <EmptyState
            title="Lista vazia."
            description="Adicione itens acima. Produtos do catálogo entram na comparação."
          />
        ) : null}
        {items.length > 0 ? (
          <ListGroup title={`Itens (${items.length})`}>
            {items.map((item) => (
              <ListRow
                key={item.id}
                className={item.checked ? 'opacity-60' : undefined}
                label={titleCase(item.description)}
                detail={`${formatQuantity(item.quantity, item.unit)}${item.product_id ? '' : ' · fora do catálogo'}`}
                onPress={() => toggleItem.mutate({ id: item.id, checked: !item.checked })}
                right={
                  <View className="flex-row items-center gap-2">
                    <View
                      className={cn(
                        'size-6 items-center justify-center rounded-full border',
                        item.checked ? 'border-primary bg-primary' : 'border-border'
                      )}>
                      {item.checked ? (
                        <Icon as={CheckIcon} size={14} className="text-primary-foreground" />
                      ) : null}
                    </View>
                    <Pressable
                      onPress={() => removeItem.mutate(item.id)}
                      accessibilityRole="button"
                      accessibilityLabel="Remover item"
                      className="p-1">
                      <Icon as={Trash2Icon} size={18} className="text-muted-foreground" />
                    </Pressable>
                  </View>
                }
              />
            ))}
          </ListGroup>
        ) : null}

        {items.length > 0 ? (
          <View className="gap-3">
            <Button
              variant={comparing ? 'secondary' : 'default'}
              onPress={() => setComparing(true)}
              disabled={linked === 0}>
              <Text>{comparing ? 'Atualizar comparação' : 'Comparar por supermercado'}</Text>
            </Button>
            {linked < items.length ? (
              <Text className="text-xs text-muted-foreground">
                {items.length - linked}{' '}
                {items.length - linked === 1
                  ? 'item fora do catálogo não entra'
                  : 'itens fora do catálogo não entram'}{' '}
                na comparação.
              </Text>
            ) : null}
            {comparison.isFetching ? <Loading label="Comparando…" /> : null}
            {comparison.error ? <ErrorNote error={comparison.error} /> : null}
            {comparison.data && comparison.data.length === 0 ? (
              <EmptyState
                title="Sem preços recentes."
                description="Nenhum mercado tem preços dos últimos 90 dias para estes itens."
              />
            ) : null}
            {comparison.data && comparison.data.length > 0 ? (
              <ListGroup title="Nos últimos 90 dias">
                {comparison.data.map((row) => (
                  <ListRow
                    key={row.store_id}
                    label={presentStoreName(row.store_name)}
                    detail={coverageLabel(row.covered_items, row.total_items)}
                    right={<Price value={row.estimated_total ?? 0} size="sm" />}>
                    {row.missing_items === 0 ? (
                      <View className="pt-1">
                        <Badge tone="primary">lista completa</Badge>
                      </View>
                    ) : null}
                  </ListRow>
                ))}
              </ListGroup>
            ) : null}
            {comparison.data && comparison.data.length > 0 ? (
              <Text className="text-xs text-muted-foreground">
                Cobertura parcial não é &ldquo;mais barato&rdquo;: o total só vale para os itens que
                o mercado tem.
              </Text>
            ) : null}
          </View>
        ) : null}

        {list.data ? (
          <View className="gap-2 pt-2">
            <Button
              variant="outline"
              className="self-start"
              onPress={confirmDeleteList}
              disabled={deleteList.isPending}>
              <Text>{deleteList.isPending ? 'Apagando…' : 'Apagar lista'}</Text>
            </Button>
            {deleteList.error ? <ErrorNote error={deleteList.error} /> : null}
          </View>
        ) : null}
      </>
    </DetailScreen>
  );
}
