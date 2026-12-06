import { Stack, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';

import { Badge, EmptyState, ErrorNote, Loading } from '@/components/feedback';
import { ListGroup, ListRow } from '@/components/list-group';
import { Price } from '@/components/price';
import { Screen } from '@/components/screen';
import { Text } from '@/components/ui/text';
import { useProduct, useProductStats, useProductStorePrices } from '@/features/products/api';
import { formatCurrency, formatDate, titleCase } from '@/lib/format';

const CONFIDENCE_LABEL = {
  LOW: 'poucos registros',
  MEDIUM: 'confiança média',
  HIGH: 'confiança alta',
} as const;
const CONFIDENCE_TONE = { LOW: 'attention', MEDIUM: 'neutral', HIGH: 'primary' } as const;

export default function ProductDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const product = useProduct(id ?? null);
  const stats = useProductStats(id ?? null);
  const storePrices = useProductStorePrices(id ?? null);

  const name = product.data ? titleCase(product.data.name) : 'Produto';
  const cheapest = storePrices.data?.[0];

  return (
    <>
      <Stack.Screen options={{ headerShown: true, title: name, headerBackTitle: 'Voltar' }} />
      <Screen topInset={false}>
        {product.isPending || stats.isPending ? <Loading /> : null}
        {product.error ? (
          <ErrorNote error={product.error} onRetry={() => product.refetch()} />
        ) : null}

        {product.data && stats.data ? (
          <>
            <View className="gap-2 rounded-xl border border-border bg-card p-5">
              <Text className="text-sm text-muted-foreground">Último preço</Text>
              {stats.data.last_price !== null ? (
                <Price value={stats.data.last_price} size="xl" />
              ) : (
                <Text className="text-muted-foreground">Sem registros nos últimos 90 dias</Text>
              )}
              <View className="flex-row flex-wrap items-center gap-2 pt-1">
                <Badge tone={CONFIDENCE_TONE[stats.data.confidence]}>
                  {CONFIDENCE_LABEL[stats.data.confidence]}
                </Badge>
                <Text className="text-xs text-muted-foreground">
                  {stats.data.records} {stats.data.records === 1 ? 'registro' : 'registros'} em{' '}
                  {stats.data.stores} {stats.data.stores === 1 ? 'loja' : 'lojas'} ·{' '}
                  {stats.data.window_days} dias
                </Text>
              </View>
              {product.data.package_quantity && product.data.package_unit ? (
                <Text className="text-xs text-muted-foreground">
                  Embalagem: {product.data.package_quantity}{' '}
                  {product.data.package_unit.toLowerCase()}
                  {product.data.variant ? ` · ${product.data.variant.toLowerCase()}` : ''}
                </Text>
              ) : null}
            </View>

            {stats.data.records > 0 ? (
              <ListGroup title="Nos últimos 90 dias">
                <ListRow
                  label="Menor preço"
                  right={
                    <Text className="font-sans-medium text-foreground">
                      {formatCurrency(stats.data.min_price)}
                    </Text>
                  }
                />
                <ListRow
                  label="Preço médio"
                  right={
                    <Text className="font-sans-medium text-foreground">
                      {formatCurrency(stats.data.avg_price)}
                    </Text>
                  }
                />
                <ListRow
                  label="Maior preço"
                  right={
                    <Text className="font-sans-medium text-foreground">
                      {formatCurrency(stats.data.max_price)}
                    </Text>
                  }
                />
              </ListGroup>
            ) : null}

            {storePrices.data && storePrices.data.length > 0 ? (
              <ListGroup title="Onde está mais barato">
                {storePrices.data.map((row) => (
                  <ListRow
                    key={row.store_id}
                    label={titleCase(row.store_name)}
                    detail={`${formatDate(row.observed_at)}${row.store_city ? ` · ${titleCase(row.store_city)}` : ''}${
                      row.base_unit !== 'UN' || row.unit !== 'UN'
                        ? ` · ${formatCurrency(row.base_unit_price)}/${row.base_unit.toLowerCase()}`
                        : ''
                    }`}
                    right={
                      <View className="items-end gap-1">
                        <Price
                          value={row.unit_price}
                          size="sm"
                          tone={
                            cheapest &&
                            row.store_id === cheapest.store_id &&
                            storePrices.data.length > 1
                              ? 'primary'
                              : 'default'
                          }
                        />
                      </View>
                    }
                  />
                ))}
              </ListGroup>
            ) : (
              <EmptyState
                title="Ainda sem comparação."
                description="Quando este produto aparecer em notas de outros mercados, os preços entram aqui."
              />
            )}
            {storePrices.error ? <ErrorNote error={storePrices.error} /> : null}
          </>
        ) : null}
      </Screen>
    </>
  );
}
