import * as React from 'react';
import { Alert, Share, View } from 'react-native';

import { ErrorNote, Loading } from '@/components/feedback';
import { Field } from '@/components/field';
import { ListGroup, ListRow } from '@/components/list-group';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useAuthSession } from '@/features/auth/auth-session';
import {
  useCreateInvite,
  useCurrentHousehold,
  useHouseholdMembers,
  useJoinHousehold,
  useProfile,
  useRenameHousehold,
  useUpdateDisplayName,
} from '@/features/households/api';
import { formatDateTime } from '@/lib/format';

export default function AccountScreen() {
  const { user, signOut } = useAuthSession();
  const profile = useProfile();
  const { household, data: memberships, isPending } = useCurrentHousehold();
  const members = useHouseholdMembers(household?.id ?? null);
  const createInvite = useCreateInvite(household?.id ?? null);
  const joinHousehold = useJoinHousehold();
  const renameHousehold = useRenameHousehold();
  const updateDisplayName = useUpdateDisplayName();

  const [inviteCode, setInviteCode] = React.useState('');
  const [editingName, setEditingName] = React.useState<string | null>(null);
  const [editingHousehold, setEditingHousehold] = React.useState<string | null>(null);

  const role = memberships?.[0]?.role;

  async function shareInvite(code: string, expiresAt: string) {
    await Share.share({
      message: `Entre na minha família no Smart Compras com o código ${code} (vale até ${formatDateTime(expiresAt)}).`,
    });
  }

  function confirmSignOut() {
    Alert.alert('Sair da conta', 'Você precisará entrar de novo para ver suas compras.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: () => signOut().catch(() => {}) },
    ]);
  }

  return (
    <Screen>
      <View className="gap-1">
        <Text className="font-sans-bold text-3xl tracking-tight text-foreground">Conta</Text>
        <Text className="text-muted-foreground">{user?.email}</Text>
      </View>

      <ListGroup title="Perfil">
        {editingName === null ? (
          <ListRow
            label={profile.data?.display_name ?? '—'}
            detail="Nome exibido para a família"
            onPress={() => setEditingName(profile.data?.display_name ?? '')}
          />
        ) : (
          <View className="gap-3 p-4">
            <Field label="Nome" value={editingName} onChangeText={setEditingName} autoFocus />
            <View className="flex-row gap-2">
              <Button
                size="sm"
                disabled={editingName.trim().length < 2 || updateDisplayName.isPending}
                onPress={() =>
                  updateDisplayName.mutateAsync(editingName).then(() => setEditingName(null))
                }>
                <Text>Salvar</Text>
              </Button>
              <Button size="sm" variant="ghost" onPress={() => setEditingName(null)}>
                <Text>Cancelar</Text>
              </Button>
            </View>
            {updateDisplayName.error ? <ErrorNote error={updateDisplayName.error} /> : null}
          </View>
        )}
      </ListGroup>

      {isPending ? <Loading /> : null}
      {household ? (
        <ListGroup title="Família">
          {editingHousehold === null ? (
            <ListRow
              label={household.name}
              detail={
                role === 'owner' ? 'Você administra esta família' : 'Você participa desta família'
              }
              onPress={role === 'owner' ? () => setEditingHousehold(household.name) : undefined}
            />
          ) : (
            <View className="gap-3 p-4">
              <Field
                label="Nome da família"
                value={editingHousehold}
                onChangeText={setEditingHousehold}
                autoFocus
              />
              <View className="flex-row gap-2">
                <Button
                  size="sm"
                  disabled={editingHousehold.trim().length < 1 || renameHousehold.isPending}
                  onPress={() =>
                    renameHousehold
                      .mutateAsync({ householdId: household.id, name: editingHousehold })
                      .then(() => setEditingHousehold(null))
                  }>
                  <Text>Salvar</Text>
                </Button>
                <Button size="sm" variant="ghost" onPress={() => setEditingHousehold(null)}>
                  <Text>Cancelar</Text>
                </Button>
              </View>
              {renameHousehold.error ? <ErrorNote error={renameHousehold.error} /> : null}
            </View>
          )}
          {(members.data ?? []).map((member) => (
            <ListRow
              key={member.userId}
              label={member.profile?.display_name ?? 'Membro'}
              detail={
                member.role === 'owner'
                  ? 'Administrador'
                  : `Entrou em ${formatDateTime(member.joinedAt)}`
              }
            />
          ))}
          <View className="gap-3 p-4">
            <Text className="text-sm text-muted-foreground">
              Convide quem mora com você: a pessoa cria a conta e informa o código. Compras e listas
              passam a ser compartilhadas.
            </Text>
            {createInvite.data ? (
              <View className="gap-2 rounded-lg bg-secondary p-3">
                <Text
                  className="font-sans-bold text-2xl tracking-widest text-foreground"
                  selectable>
                  {createInvite.data.code}
                </Text>
                <Text className="text-xs text-muted-foreground">
                  Vale até {formatDateTime(createInvite.data.expiresAt)}, para uma pessoa.
                </Text>
                <Button
                  size="sm"
                  variant="outline"
                  className="self-start"
                  onPress={() => shareInvite(createInvite.data.code, createInvite.data.expiresAt)}>
                  <Text>Compartilhar código</Text>
                </Button>
              </View>
            ) : (
              <Button
                variant="outline"
                className="self-start"
                disabled={createInvite.isPending}
                onPress={() => createInvite.mutate()}>
                <Text>{createInvite.isPending ? 'Gerando…' : 'Gerar código de convite'}</Text>
              </Button>
            )}
            {createInvite.error ? <ErrorNote error={createInvite.error} /> : null}
          </View>
        </ListGroup>
      ) : null}

      <ListGroup title="Entrar em outra família">
        <View className="gap-3 p-4">
          <Field
            label="Código de convite"
            value={inviteCode}
            onChangeText={(text) => setInviteCode(text.toUpperCase())}
            autoCapitalize="characters"
            autoCorrect={false}
            maxLength={8}
            hint="Se sua família ainda não tem compras, ela será substituída pela família do convite."
          />
          <Button
            variant="secondary"
            className="self-start"
            disabled={inviteCode.trim().length !== 8 || joinHousehold.isPending}
            onPress={() => joinHousehold.mutateAsync(inviteCode).then(() => setInviteCode(''))}>
            <Text>{joinHousehold.isPending ? 'Entrando…' : 'Entrar na família'}</Text>
          </Button>
          {joinHousehold.isSuccess ? (
            <Text className="text-sm text-primary">Pronto! Você agora faz parte da família.</Text>
          ) : null}
          {joinHousehold.error ? <ErrorNote error={joinHousehold.error} /> : null}
        </View>
      </ListGroup>

      <Button variant="outline" onPress={confirmSignOut} className="self-start">
        <Text>Sair da conta</Text>
      </Button>
    </Screen>
  );
}
