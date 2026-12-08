import { useLocalSearchParams } from 'expo-router';
import { CameraIcon, ImageIcon, Trash2Icon } from 'lucide-react-native';
import * as React from 'react';
import { Alert, Pressable, View } from 'react-native';

import { DetailScreen, HeroHeader } from '@/components/detail-screen';
import { Badge, EmptyState, ErrorNote, Loading } from '@/components/feedback';
import { ListGroup, ListRow } from '@/components/list-group';
import { Price } from '@/components/price';
import { ProductImage } from '@/components/product-image';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useProfile } from '@/features/households/api';
import { useProduct, useProductStats, useProductStorePrices } from '@/features/products/api';
import { pickProductPhoto, useSetProductImage } from '@/features/products/images';
import { presentStoreName } from '@/features/stores/naming';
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
  const profile = useProfile();
  const isAdmin = profile.data?.role === 'admin';
  const [choosingPhoto, setChoosingPhoto] = React.useState(false);
  const name = product.data ? titleCase(product.data.name) : 'Produto';
  const cheapest = storePrices.data?.[0];
  const packaging =
    product.data?.package_quantity && product.data.package_unit
      ? `${product.data.package_quantity} ${product.data.package_unit.toLowerCase()}${product.data.variant ? ` · ${product.data.variant.toLowerCase()}` : ''}`
      : null;

  return (
    <DetailScreen>
      <HeroHeader eyebrow="Produto" title={name}>
        {packaging ? (
          <Text className="text-sm text-muted-foreground">Embalagem: {packaging}</Text>
        ) : null}
      </HeroHeader>

      {product.data && (isAdmin || product.data.image_path) ? (
        <ProductPhotoCard
          product={product.data}
          canChange={isAdmin}
          canRemove={isAdmin && !!product.data.image_path}
          onChange={() => setChoosingPhoto(true)}
        />
      ) : null}

      {product.isPending || stats.isPending ? <Loading /> : null}
      {product.error ? <ErrorNote error={product.error} onRetry={() => product.refetch()} /> : null}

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
                  label={presentStoreName(row.store_name)}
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

      {product.data && choosingPhoto ? (
        <PhotoSourceSheet productId={product.data.id} onClose={() => setChoosingPhoto(false)} />
      ) : null}
    </DetailScreen>
  );
}

/* Photo ------------------------------------------------------------------------------------------------ */

function ProductPhotoCard({
  product,
  canChange,
  canRemove,
  onChange,
}: {
  product: { id: string; image_path: string | null };
  canChange: boolean;
  canRemove: boolean;
  onChange: () => void;
}) {
  const setImage = useSetProductImage();

  function confirmRemove() {
    Alert.alert('Remover foto', 'O produto fica sem foto para todo mundo.', [
      { text: 'Cancelar', style: 'cancel' },
      {
        text: 'Remover',
        style: 'destructive',
        onPress: () =>
          setImage.mutateAsync({ productId: product.id, localUri: null }).catch(() => {}),
      },
    ]);
  }

  return (
    <View className="gap-3">
      <View className="flex-row items-center gap-4 rounded-xl border border-border bg-card p-4">
        <ProductImage path={product.image_path} size={88} />
        <View className="flex-1 gap-2">
          <Text className="text-sm text-muted-foreground">
            {product.image_path
              ? 'Foto compartilhada com todo mundo que usa o app.'
              : 'Sem foto ainda. Só administradores adicionam fotos; elas valem para todo mundo.'}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {canChange ? (
              <Button variant="outline" size="sm" onPress={onChange} disabled={setImage.isPending}>
                <Icon as={CameraIcon} size={16} className="text-foreground" />
                <Text>{product.image_path ? 'Trocar foto' : 'Adicionar foto'}</Text>
              </Button>
            ) : null}
            {canRemove ? (
              <Button
                variant="ghost"
                size="sm"
                onPress={confirmRemove}
                disabled={setImage.isPending}>
                <Icon as={Trash2Icon} size={16} className="text-destructive" />
                <Text className="text-destructive">Remover</Text>
              </Button>
            ) : null}
          </View>
        </View>
      </View>
      {setImage.error ? <ErrorNote error={setImage.error} /> : null}
    </View>
  );
}

function PhotoSourceSheet({ productId, onClose }: { productId: string; onClose: () => void }) {
  const setImage = useSetProductImage();
  const [busy, setBusy] = React.useState<'camera' | 'library' | null>(null);

  async function choose(source: 'camera' | 'library') {
    setBusy(source);
    try {
      const uri = await pickProductPhoto(source);
      if (!uri) return;
      await setImage.mutateAsync({ productId, localUri: uri });
      onClose();
    } catch {
      // Rendered below.
    } finally {
      setBusy(null);
    }
  }

  return (
    <Sheet
      visible
      onClose={onClose}
      title="Foto do produto"
      description="Enquadre só o produto. A foto é reduzida antes de subir e fica visível para todas as famílias.">
      <View className="overflow-hidden rounded-xl border border-border">
        <Pressable
          onPress={() => choose('camera')}
          disabled={busy !== null}
          accessibilityRole="button"
          className="flex-row items-center gap-3 border-b border-border px-4 py-3.5 active:bg-accent">
          <View className="size-9 items-center justify-center rounded-full bg-primary/10">
            <Icon as={CameraIcon} size={18} className="text-primary" />
          </View>
          <Text className="flex-1 font-sans-medium text-base text-foreground">
            {busy === 'camera' ? 'Enviando…' : 'Tirar foto agora'}
          </Text>
        </Pressable>
        <Pressable
          onPress={() => choose('library')}
          disabled={busy !== null}
          accessibilityRole="button"
          className="flex-row items-center gap-3 px-4 py-3.5 active:bg-accent">
          <View className="size-9 items-center justify-center rounded-full bg-primary/10">
            <Icon as={ImageIcon} size={18} className="text-primary" />
          </View>
          <Text className="flex-1 font-sans-medium text-base text-foreground">
            {busy === 'library' ? 'Enviando…' : 'Escolher da galeria'}
          </Text>
        </Pressable>
      </View>
      {setImage.error ? (
        <View className="pt-3">
          <ErrorNote error={setImage.error} />
        </View>
      ) : null}
    </Sheet>
  );
}
