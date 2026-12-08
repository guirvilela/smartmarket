import { router } from 'expo-router';
import * as React from 'react';
import { View } from 'react-native';

import { Badge, EmptyState, ErrorNote, Loading } from '@/components/feedback';
import { Field } from '@/components/field';
import { ListGroup, ListRow } from '@/components/list-group';
import { Screen } from '@/components/screen';
import { Segmented } from '@/components/segmented';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useCurrentHousehold } from '@/features/households/api';
import { useCreateShoppingList, useShoppingLists } from '@/features/lists/api';
import { VISIBILITY_OPTIONS, type Visibility } from '@/features/visibility';
import { formatDate } from '@/lib/format';

export default function ListsScreen() {
  const { household } = useCurrentHousehold();
  const lists = useShoppingLists(household?.id ?? null);
  const createList = useCreateShoppingList(household?.id ?? null);
  const [creating, setCreating] = React.useState(false);
  const [name, setName] = React.useState('');
  const [visibility, setVisibility] = React.useState<Visibility>('FAMILY');

  async function create() {
    if (name.trim().length === 0) return;
    const list = await createList.mutateAsync({ name, visibility });
    setName('');
    setVisibility('FAMILY');
    setCreating(false);
    router.push({ pathname: '/lists/[id]', params: { id: list.id } });
  }

  return (
    <Screen>
      <View className="gap-1">
        <Text className="font-sans-bold text-3xl tracking-tight text-foreground">Listas</Text>
        <Text className="text-muted-foreground">
          Monte a lista e compare quanto ela custa em cada mercado.
        </Text>
      </View>

      {creating ? (
        <View className="gap-3 rounded-xl border border-border bg-card p-4">
          <Field
            label="Nome da lista"
            value={name}
            onChangeText={setName}
            placeholder="Feira da semana"
            autoFocus
            returnKeyType="done"
            onSubmitEditing={create}
          />
          <View className="gap-1.5">
            <Text className="font-sans-medium text-sm text-foreground">Quem vê esta lista</Text>
            <Segmented options={VISIBILITY_OPTIONS} value={visibility} onChange={setVisibility} />
            <Text className="text-xs text-muted-foreground">
              {visibility === 'FAMILY'
                ? 'Todo mundo da família vê e edita.'
                : 'Só você vê. Ninguém da família sabe que ela existe.'}
            </Text>
          </View>
          <View className="flex-row gap-2">
            <Button
              size="sm"
              onPress={create}
              disabled={name.trim().length === 0 || createList.isPending}>
              <Text>Criar lista</Text>
            </Button>
            <Button size="sm" variant="ghost" onPress={() => setCreating(false)}>
              <Text>Cancelar</Text>
            </Button>
          </View>
          {createList.error ? <ErrorNote error={createList.error} /> : null}
        </View>
      ) : (
        <Button className="self-start" onPress={() => setCreating(true)}>
          <Text>Nova lista</Text>
        </Button>
      )}

      {lists.isPending ? <Loading /> : null}
      {lists.error ? <ErrorNote error={lists.error} onRetry={() => lists.refetch()} /> : null}
      {lists.data && lists.data.length === 0 ? (
        <EmptyState
          title="Nenhuma lista ainda."
          description="Crie uma lista, adicione produtos das suas compras e veja onde o total sai mais barato."
        />
      ) : null}
      {lists.data && lists.data.length > 0 ? (
        <ListGroup>
          {lists.data.map((list) => {
            const count = list.shopping_list_items[0]?.count ?? 0;
            return (
              <ListRow
                key={list.id}
                label={list.name}
                detail={`${count} ${count === 1 ? 'item' : 'itens'} · criada em ${formatDate(list.created_at)}`}
                right={list.visibility === 'PERSONAL' ? <Badge tone="neutral">Só sua</Badge> : null}
                onPress={() => router.push({ pathname: '/lists/[id]', params: { id: list.id } })}
              />
            );
          })}
        </ListGroup>
      ) : null}
    </Screen>
  );
}
