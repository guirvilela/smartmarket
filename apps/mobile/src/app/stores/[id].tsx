import { router, useLocalSearchParams } from 'expo-router';
import {
  CheckIcon,
  ChevronRightIcon,
  LineChartIcon,
  ListPlusIcon,
  MapPinIcon,
  MinusIcon,
  PencilLineIcon,
  PlusIcon,
  ShoppingCartIcon,
  Trash2Icon,
  XIcon,
} from 'lucide-react-native';
import * as React from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { EmptyState, ErrorNote, Loading } from '@/components/feedback';
import { Field } from '@/components/field';
import { DetailScreen, HeroHeader } from '@/components/detail-screen';
import { ListGroup } from '@/components/list-group';
import { Price } from '@/components/price';
import { ProductImage } from '@/components/product-image';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useCurrentHousehold, useProfile } from '@/features/households/api';
import {
  useAddProductToList,
  useCreateShoppingList,
  useListItemsForProduct,
  useRemoveListItem,
  useShoppingList,
  useShoppingLists,
  useUpdateListItemQuantity,
  type ShoppingListWithCount,
} from '@/features/lists/api';
import { priceListAtStore, type PricedListItem } from '@/features/lists/store-pricing';
import { storeCategoryLabel } from '@/features/stores/categories';
import { useEnrichStore, useRenameStore, useStore, useStorePrices } from '@/features/stores/api';
import { formatStoreAddress, storeDisplayName, storeLegalLine } from '@/features/stores/naming';
import { formatCurrency, formatDate, formatQuantity, titleCase } from '@/lib/format';
import type { ProductLatestStorePriceRow, ShoppingListItemRow } from '@/lib/supabase/types';
import { cn } from '@/lib/utils';

const INITIAL_ROWS = 40;
const CART_BUTTON_SIZE = 56;

/**
 * One establishment (supermarket, pharmacy…): its latest price for every product seen there. Tapping a
 * product opens the actions (add to a list, price history); the shopping list lives behind the cart
 * button in the corner.
 */
export default function StoreScreen() {
  const { id, list: listParam } = useLocalSearchParams<{ id: string; list?: string }>();
  const storeId = id ?? null;
  const { household } = useCurrentHousehold();
  const profile = useProfile();
  const store = useStore(storeId);
  const prices = useStorePrices(storeId);
  const lists = useShoppingLists(household?.id ?? null);
  const enrichStore = useEnrichStore();

  // Best-effort, once per store: BrasilAPI fills in the address/category the receipt didn't carry.
  // Silent on failure (offline, rate limit…) — nothing here should interrupt browsing the store.
  const enrichedRef = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (!store.data || store.data.enriched_at || enrichedRef.current === store.data.id) return;
    enrichedRef.current = store.data.id;
    enrichStore.mutate(
      { cnpj: store.data.cnpj },
      { onError: () => console.warn('Falha ao enriquecer estabelecimento (BrasilAPI indisponível).') }
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps -- enrichStore is stable from useMutation.
  }, [store.data]);

  const [chosenListId, setChosenListId] = React.useState<string | null>(null);
  const cartListId = pickListId(lists.data, chosenListId, listParam ?? null);
  const cartList = useShoppingList(cartListId);
  const items = React.useMemo(() => cartList.data?.shopping_list_items ?? [], [cartList.data]);
  const quantityInList = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const item of items) {
      if (item.product_id)
        map.set(item.product_id, (map.get(item.product_id) ?? 0) + item.quantity);
    }
    return map;
  }, [items]);

  const [search, setSearch] = React.useState('');
  const [showAll, setShowAll] = React.useState(false);
  const [selected, setSelected] = React.useState<ProductLatestStorePriceRow | null>(null);
  const [cartOpen, setCartOpen] = React.useState(false);
  const [renaming, setRenaming] = React.useState(false);

  const normalizedSearch = normalize(search);
  const matching = React.useMemo(
    () =>
      (prices.data ?? []).filter(
        (row) =>
          normalizedSearch.length === 0 || normalize(row.product_name).includes(normalizedSearch)
      ),
    [prices.data, normalizedSearch]
  );
  const visible =
    normalizedSearch.length > 0 || showAll ? matching : matching.slice(0, INITIAL_ROWS);
  const latestObservation = prices.data?.[0]?.observed_at ?? null;
  const isAdmin = profile.data?.role === 'admin';

  return (
    <DetailScreen
      overlay={
        <>
          {cartOpen ? (
            <CartPanel
              listId={cartListId}
              listName={cartList.data?.name ?? null}
              lists={lists.data ?? []}
              onPickList={setChosenListId}
              items={items}
              prices={prices.data ?? []}
              onClose={() => setCartOpen(false)}
            />
          ) : null}
          {/* After the panel so it stays above the dimmed backdrop and reads as the close control. */}
          <CartButton count={items.length} open={cartOpen} onPress={() => setCartOpen((v) => !v)} />
          {/* Sheets mount only while open so their local state starts fresh every time. */}
          {selected ? (
            <ProductSheet
              product={selected}
              lists={lists.data ?? []}
              householdId={household?.id ?? null}
              onClose={() => setSelected(null)}
              onAdded={(listId) => {
                setChosenListId(listId);
                setSelected(null);
              }}
            />
          ) : null}
          {renaming && store.data ? (
            <RenameSheet
              storeId={store.data.id}
              currentName={store.data.display_name}
              onClose={() => setRenaming(false)}
            />
          ) : null}
        </>
      }>
      <HeroHeader eyebrow={storeCategoryLabel(store.data?.category)} title={storeDisplayName(store.data)}>
        {store.isPending ? <Loading /> : null}
        {store.error ? <ErrorNote error={store.error} onRetry={() => store.refetch()} /> : null}
        {store.data ? (
          <>
            {storeLegalLine(store.data) ? (
              <Text className="text-sm text-muted-foreground">{storeLegalLine(store.data)}</Text>
            ) : null}
            {formatStoreAddress(store.data) ? (
              <View className="flex-row items-start gap-1.5 pt-1">
                <Icon as={MapPinIcon} size={15} className="mt-0.5 text-muted-foreground" />
                <Text className="flex-1 text-sm text-muted-foreground">
                  {formatStoreAddress(store.data)}
                </Text>
              </View>
            ) : null}
            {prices.data ? (
              <Text className="pt-1 text-xs text-muted-foreground">
                {prices.data.length}{' '}
                {prices.data.length === 1 ? 'produto com preço' : 'produtos com preço'}
                {latestObservation ? ` · atualizado ${formatDate(latestObservation)}` : ''}
              </Text>
            ) : null}
            {isAdmin ? (
              <Pressable
                onPress={() => setRenaming(true)}
                accessibilityRole="button"
                className="flex-row items-center gap-1.5 self-start pt-2">
                <Icon as={PencilLineIcon} size={15} className="text-primary" />
                <Text className="font-sans-medium text-sm text-primary">
                  {store.data.display_name ? 'Editar apelido' : 'Dar um apelido'}
                </Text>
              </Pressable>
            ) : null}
          </>
        ) : null}
      </HeroHeader>

      <View className="gap-3">
        <Field
          label="Buscar produto"
          value={search}
          onChangeText={setSearch}
          placeholder="Arroz, café, leite…"
        />
        {prices.isPending ? <Loading label="Carregando preços…" /> : null}
        {prices.error ? <ErrorNote error={prices.error} onRetry={() => prices.refetch()} /> : null}
        {prices.data && prices.data.length === 0 ? (
          <EmptyState
            title="Nenhum preço registrado aqui."
            description="Escaneie uma nota deste mercado para começar."
          />
        ) : null}
        {visible.length > 0 ? (
          <ListGroup title="Preços">
            {visible.map((row) => (
              <ProductPriceRow
                key={row.product_id}
                row={row}
                quantityInList={quantityInList.get(row.product_id) ?? 0}
                onPress={() => setSelected(row)}
              />
            ))}
          </ListGroup>
        ) : null}
        {matching.length > visible.length ? (
          <Button variant="outline" onPress={() => setShowAll(true)}>
            <Text>Mostrar todos os {matching.length} produtos</Text>
          </Button>
        ) : null}
        {prices.data && prices.data.length > 0 && matching.length === 0 ? (
          <Text className="text-sm text-muted-foreground">
            Nenhum produto deste mercado combina com a busca.
          </Text>
        ) : null}
      </View>
      {/* Room so the last row is not hidden behind the cart button. */}
      <View style={{ height: CART_BUTTON_SIZE + 16 }} />
    </DetailScreen>
  );
}

/** The list the cart shows: the one chosen here, else the one the home screen passed, else the first. */
function pickListId(
  lists: ShoppingListWithCount[] | undefined,
  chosen: string | null,
  fromParams: string | null
): string | null {
  if (!lists || lists.length === 0) return null;
  for (const candidate of [chosen, fromParams]) {
    if (candidate && lists.some((list) => list.id === candidate)) return candidate;
  }
  return lists[0]?.id ?? null;
}

function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .trim();
}

function unitSuffix(unit: string): string | null {
  return unit.toUpperCase() === 'UN' ? null : `por ${unit.toLowerCase()}`;
}

function ProductPriceRow({
  row,
  quantityInList,
  onPress,
}: {
  row: ProductLatestStorePriceRow;
  quantityInList: number;
  onPress: () => void;
}) {
  const suffix = unitSuffix(row.unit);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${titleCase(row.product_name)}, ${formatCurrency(row.unit_price)}${suffix ? ` ${suffix}` : ''}`}
      className="flex-row items-center gap-3 px-4 py-3 active:bg-accent">
      <ProductImage path={row.product_image_path} size={44} />
      <View className="flex-1 gap-0.5">
        <Text className="font-sans-medium text-base text-foreground">
          {titleCase(row.product_name)}
        </Text>
        <Text className="text-sm text-muted-foreground">
          atualizado {formatDate(row.observed_at)}
          {quantityInList > 0 ? ` · na lista ×${formatQuantity(quantityInList)}` : ''}
        </Text>
      </View>
      <View className="items-end">
        <Price value={row.unit_price} size="md" />
        {suffix ? <Text className="text-xs text-muted-foreground">{suffix}</Text> : null}
      </View>
    </Pressable>
  );
}

/* Product actions ------------------------------------------------------------------------------------- */

function ProductSheet({
  product,
  lists,
  householdId,
  onClose,
  onAdded,
}: {
  product: ProductLatestStorePriceRow;
  lists: ShoppingListWithCount[];
  householdId: string | null;
  onClose: () => void;
  onAdded: (listId: string) => void;
}) {
  const [mode, setMode] = React.useState<'actions' | 'pick-list'>('actions');
  const inLists = useListItemsForProduct(product.product_id);
  const addToList = useAddProductToList();
  const createList = useCreateShoppingList(householdId);

  async function add(listId: string) {
    const existing = inLists.data?.find((row) => row.list_id === listId) ?? null;
    try {
      await addToList.mutateAsync({
        listId,
        productId: product.product_id,
        description: product.product_name,
        quantity: 1,
        unit: product.unit,
        existing,
      });
      onAdded(listId);
    } catch {
      // The mutation exposes the error; it is rendered inside the sheet.
    }
  }

  async function createAndAdd() {
    try {
      const created = await createList.mutateAsync('Minha lista');
      await add(created.id);
    } catch {
      // Rendered below.
    }
  }

  const suffix = unitSuffix(product.unit);
  return (
    <Sheet
      visible
      onClose={onClose}
      title={titleCase(product.product_name)}
      description={`${formatCurrency(product.unit_price)}${suffix ? ` ${suffix}` : ''} · atualizado ${formatDate(product.observed_at)}`}>
      {mode === 'actions' ? (
        <View className="overflow-hidden rounded-xl border border-border">
          <SheetAction
            icon={ListPlusIcon}
            label="Adicionar à lista"
            detail={
              lists.length === 0
                ? 'Você ainda não tem uma lista'
                : lists.length === 1
                  ? lists[0]!.name
                  : `${lists.length} listas`
            }
            onPress={() => setMode('pick-list')}
          />
          <SheetAction
            icon={LineChartIcon}
            label="Ver histórico de preços"
            detail="Preço por supermercado e evolução"
            onPress={() => {
              onClose();
              router.push({ pathname: '/products/[id]', params: { id: product.product_id } });
            }}
            last
          />
        </View>
      ) : null}
      {mode === 'pick-list' ? (
        <View className="gap-3">
          <Text className="font-sans-medium text-sm text-foreground">Em qual lista?</Text>
          {lists.length > 0 ? (
            <View className="overflow-hidden rounded-xl border border-border">
              {lists.map((list, index) => {
                const existing = inLists.data?.find((row) => row.list_id === list.id) ?? null;
                const count = list.shopping_list_items[0]?.count ?? 0;
                return (
                  <SheetAction
                    key={list.id}
                    icon={existing ? CheckIcon : PlusIcon}
                    label={list.name}
                    detail={`${count} ${count === 1 ? 'item' : 'itens'}${existing ? ` · já tem ×${formatQuantity(existing.quantity)}; toque para somar 1` : ''}`}
                    onPress={() => add(list.id)}
                    disabled={addToList.isPending}
                    last={index === lists.length - 1}
                  />
                );
              })}
            </View>
          ) : (
            <Button onPress={createAndAdd} disabled={createList.isPending || addToList.isPending}>
              <Text>Criar minha lista e adicionar</Text>
            </Button>
          )}
          {addToList.error ? <ErrorNote error={addToList.error} /> : null}
          {createList.error ? <ErrorNote error={createList.error} /> : null}
          <Button
            variant="ghost"
            size="sm"
            className="self-start"
            onPress={() => setMode('actions')}>
            <Text>Voltar</Text>
          </Button>
        </View>
      ) : null}
    </Sheet>
  );
}

function SheetAction({
  icon,
  label,
  detail,
  onPress,
  disabled,
  last,
}: {
  icon: React.ComponentProps<typeof Icon>['as'];
  label: string;
  detail?: string;
  onPress: () => void;
  disabled?: boolean;
  last?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      className={cn(
        'flex-row items-center gap-3 px-4 py-3.5 active:bg-accent',
        !last && 'border-b border-border',
        disabled && 'opacity-60'
      )}>
      <View className="size-9 items-center justify-center rounded-full bg-primary/10">
        <Icon as={icon} size={18} className="text-primary" />
      </View>
      <View className="flex-1 gap-0.5">
        <Text className="font-sans-medium text-base text-foreground">{label}</Text>
        {detail ? <Text className="text-xs text-muted-foreground">{detail}</Text> : null}
      </View>
      <Icon as={ChevronRightIcon} size={18} className="text-muted-foreground" />
    </Pressable>
  );
}

/* Cart ------------------------------------------------------------------------------------------------- */

function CartButton({
  count,
  open,
  onPress,
}: {
  count: number;
  open: boolean;
  onPress: () => void;
}) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={
        open
          ? 'Fechar lista de compras'
          : `Lista de compras, ${count} ${count === 1 ? 'item' : 'itens'}`
      }
      className="absolute right-5 items-center justify-center rounded-full bg-primary active:bg-primary/90"
      style={{
        bottom: insets.bottom + 20,
        width: CART_BUTTON_SIZE,
        height: CART_BUTTON_SIZE,
        shadowColor: '#000',
        shadowOpacity: 0.18,
        shadowRadius: 8,
        shadowOffset: { width: 0, height: 4 },
        elevation: 6,
      }}>
      <Icon as={open ? XIcon : ShoppingCartIcon} size={26} className="text-primary-foreground" />
      {count > 0 ? (
        <View className="absolute -right-1 -top-1 h-6 min-w-6 items-center justify-center rounded-full border-2 border-background bg-foreground px-1.5">
          <Text className="font-sans-semibold text-xs text-background">{count}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

function CartPanel({
  listId,
  listName,
  lists,
  onPickList,
  items,
  prices,
  onClose,
}: {
  listId: string | null;
  listName: string | null;
  lists: ShoppingListWithCount[];
  onPickList: (listId: string) => void;
  items: ShoppingListItemRow[];
  prices: ProductLatestStorePriceRow[];
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const pricing = React.useMemo(() => priceListAtStore(items, prices), [items, prices]);
  return (
    <>
      {/* Dimmed backdrop: makes it obvious the cart is open and that the list behind is not tappable. */}
      <Pressable
        className="absolute inset-0 bg-foreground/50"
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel="Fechar lista de compras"
      />
      <View
        className="absolute left-5 right-5 overflow-hidden rounded-2xl border border-border bg-card"
        style={{
          bottom: insets.bottom + 20 + CART_BUTTON_SIZE + 12,
          maxHeight: '55%',
          shadowColor: '#000',
          shadowOpacity: 0.12,
          shadowRadius: 12,
          shadowOffset: { width: 0, height: 6 },
          elevation: 8,
        }}>
        <View className="flex-row items-center gap-3 border-b border-border px-4 py-3">
          <View className="flex-1 gap-0.5">
            <Text className="font-sans-semibold text-base text-foreground">
              {listName ?? 'Lista de compras'}
            </Text>
            <Text className="text-xs text-muted-foreground">
              {items.length === 0
                ? 'Nenhum produto ainda'
                : `${pricing.covered} ${pricing.covered === 1 ? 'produto com preço' : 'produtos com preço'} aqui${pricing.missing > 0 ? ` · ${pricing.missing} sem preço` : ''}`}
            </Text>
          </View>
          {listId ? (
            <Pressable
              onPress={() => {
                onClose();
                router.push({ pathname: '/lists/[id]', params: { id: listId } });
              }}
              accessibilityRole="button"
              className="flex-row items-center gap-0.5">
              <Text className="font-sans-medium text-sm text-primary">Abrir lista</Text>
              <Icon as={ChevronRightIcon} size={16} className="text-primary" />
            </Pressable>
          ) : null}
        </View>
        {lists.length > 1 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerClassName="gap-2 px-4 py-2">
            {lists.map((list) => (
              <Pressable
                key={list.id}
                onPress={() => onPickList(list.id)}
                accessibilityRole="button"
                className={cn(
                  'rounded-full border px-3 py-1',
                  list.id === listId ? 'border-primary bg-primary/10' : 'border-border'
                )}>
                <Text
                  className={cn(
                    'font-sans-medium text-xs',
                    list.id === listId ? 'text-primary' : 'text-foreground'
                  )}>
                  {list.name}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        ) : null}
        <ScrollView bounces={false}>
          {items.length === 0 ? (
            <Text className="px-4 py-5 text-sm text-muted-foreground">
              Toque em um produto acima para adicionar à lista.
            </Text>
          ) : null}
          {listId
            ? pricing.items.map((entry, index) => (
                <CartRow
                  key={entry.item.id}
                  entry={entry}
                  listId={listId}
                  last={index === pricing.items.length - 1}
                />
              ))
            : null}
        </ScrollView>
        {items.length > 0 ? (
          <View className="flex-row items-center justify-between border-t border-border px-4 py-3">
            <Text className="text-sm text-muted-foreground">Total neste mercado</Text>
            <Price value={pricing.subtotal} size="md" />
          </View>
        ) : null}
      </View>
    </>
  );
}

function CartRow({
  entry,
  listId,
  last,
}: {
  entry: PricedListItem;
  listId: string;
  last: boolean;
}) {
  const update = useUpdateListItemQuantity(listId);
  const remove = useRemoveListItem(listId);
  const { item, price, subtotal } = entry;
  const unit = (item.unit ?? price?.unit ?? 'UN').toUpperCase();
  const step = unit === 'KG' || unit === 'L' ? 0.5 : 1;
  const busy = update.isPending || remove.isPending;
  const atMinimum = item.quantity <= step;
  // "R$ 4,99 cada" for a single unit; the line total is only worth printing once it differs.
  const detail = price
    ? `${formatCurrency(price.unit_price)} ${unitSuffix(price.unit) ?? 'cada'}${subtotal !== null && item.quantity !== 1 ? ` · ${formatCurrency(subtotal)}` : ''}`
    : item.product_id
      ? 'Sem preço neste mercado'
      : 'Fora do catálogo: sem preço';
  return (
    <View
      className={cn('flex-row items-center gap-3 px-4 py-2.5', !last && 'border-b border-border')}>
      <View className="flex-1 gap-0.5">
        <Text className="font-sans-medium text-sm text-foreground" numberOfLines={2}>
          {titleCase(item.description)}
        </Text>
        <Text className="text-xs text-muted-foreground">{detail}</Text>
      </View>
      <View
        className={cn(
          'flex-row items-center rounded-full border border-border',
          busy && 'opacity-50'
        )}>
        <Pressable
          onPress={() =>
            atMinimum
              ? remove.mutate(item.id)
              : update.mutate({ id: item.id, quantity: round3(item.quantity - step) })
          }
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel={atMinimum ? 'Remover da lista' : 'Diminuir quantidade'}
          className="size-8 items-center justify-center">
          <Icon
            as={atMinimum ? Trash2Icon : MinusIcon}
            size={16}
            className={atMinimum ? 'text-destructive' : 'text-foreground'}
          />
        </Pressable>
        <Text
          className="min-w-10 text-center font-sans-medium text-sm text-foreground"
          style={{ fontVariant: ['tabular-nums'] }}>
          {formatQuantity(item.quantity, item.unit)}
        </Text>
        <Pressable
          onPress={() => update.mutate({ id: item.id, quantity: round3(item.quantity + step) })}
          disabled={busy}
          accessibilityRole="button"
          accessibilityLabel="Aumentar quantidade"
          className="size-8 items-center justify-center">
          <Icon as={PlusIcon} size={16} className="text-foreground" />
        </Pressable>
      </View>
    </View>
  );
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000;
}

/* Admin rename ----------------------------------------------------------------------------------------- */

function RenameSheet({
  storeId,
  currentName,
  onClose,
}: {
  storeId: string;
  currentName: string | null;
  onClose: () => void;
}) {
  const rename = useRenameStore();
  const [draft, setDraft] = React.useState(currentName ?? '');

  async function save(name: string) {
    try {
      await rename.mutateAsync({ storeId, displayName: name });
      onClose();
    } catch {
      // Rendered below.
    }
  }

  return (
    <Sheet
      visible
      onClose={onClose}
      title="Apelido do supermercado"
      description="Como ele é conhecido por aqui. O apelido vale para todas as famílias que usam o app.">
      <View className="gap-3">
        <Field
          label="Apelido"
          value={draft}
          onChangeText={setDraft}
          placeholder="Supermercado Alvorada"
          autoFocus
          maxLength={120}
          returnKeyType="done"
          onSubmitEditing={() => save(draft)}
        />
        {rename.error ? <ErrorNote error={rename.error} /> : null}
        <View className="flex-row gap-2 pt-1">
          {currentName ? (
            <Button variant="outline" onPress={() => save('')} disabled={rename.isPending}>
              <Text>Remover apelido</Text>
            </Button>
          ) : null}
          <Button
            className="flex-1"
            onPress={() => save(draft)}
            disabled={rename.isPending || draft.trim().length === 0}>
            <Text>{rename.isPending ? 'Salvando…' : 'Salvar'}</Text>
          </Button>
        </View>
      </View>
    </Sheet>
  );
}
