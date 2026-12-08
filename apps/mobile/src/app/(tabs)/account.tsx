import { CheckIcon, MoonIcon, SmartphoneIcon, SunIcon } from 'lucide-react-native';
import * as React from 'react';
import { Alert, Pressable, Share, View } from 'react-native';

import { Badge, ErrorNote, Loading } from '@/components/feedback';
import { Field } from '@/components/field';
import { ListGroup, ListRow } from '@/components/list-group';
import { Screen } from '@/components/screen';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { useAuthSession } from '@/features/auth/auth-session';
import {
  useCreateInvite,
  useCurrentHousehold,
  useHouseholdMembers,
  useJoinHousehold,
  useLeaveHousehold,
  useProfile,
  useRemoveMember,
  useRenameHousehold,
  useUpdateDisplayName,
  type HouseholdMember,
} from '@/features/households/api';
import { APPEARANCE_OPTIONS, useAppearance } from '@/features/settings/appearance';
import { formatDate, formatDateTime } from '@/lib/format';
import type { HouseholdRow } from '@/lib/supabase/types';
import { cn } from '@/lib/utils';

/** Name every household is born with; inviting requires replacing it. */
const DEFAULT_HOUSEHOLD_NAME = 'Minha família';

export default function AccountScreen() {
  const { user, signOut } = useAuthSession();
  const profile = useProfile();
  const { household, data: memberships, isPending } = useCurrentHousehold();
  const members = useHouseholdMembers(household?.id ?? null);
  const joinHousehold = useJoinHousehold();
  const leaveHousehold = useLeaveHousehold();
  const removeMember = useRemoveMember(household?.id ?? null);
  const updateDisplayName = useUpdateDisplayName();
  const { appearance, setAppearance } = useAppearance();

  const [editingName, setEditingName] = React.useState<string | null>(null);
  const [inviting, setInviting] = React.useState(false);
  const [renaming, setRenaming] = React.useState(false);
  const [joinedHousehold, setJoinedHousehold] = React.useState<HouseholdRow | null>(null);

  const role = memberships?.[0]?.role ?? null;
  const isOwner = role === 'owner';
  const memberCount = members.data?.length ?? 0;
  const alone = memberCount <= 1;

  function confirmSignOut() {
    Alert.alert('Sair da conta', 'Você precisará entrar de novo para ver suas compras.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Sair', style: 'destructive', onPress: () => signOut().catch(() => {}) },
    ]);
  }

  function confirmLeave() {
    if (!household) return;
    Alert.alert(
      'Sair da família',
      `Você deixa "${household.name}". Suas compras e listas vão com você para uma família nova, só sua.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Sair da família',
          style: 'destructive',
          onPress: () => leaveHousehold.mutateAsync(household.id).catch(() => {}),
        },
      ]
    );
  }

  function confirmRemove(member: HouseholdMember) {
    Alert.alert(
      'Remover da família',
      `${member.profile?.display_name ?? 'Esta pessoa'} deixa de ver as compras e listas da família.`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Remover',
          style: 'destructive',
          onPress: () => removeMember.mutateAsync(member.userId).catch(() => {}),
        },
      ]
    );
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

      {joinedHousehold ? (
        <View className="gap-1 rounded-xl bg-primary/10 p-4">
          <Text className="font-sans-semibold text-primary">
            Pronto! Você entrou em {joinedHousehold.name}.
          </Text>
          <Text className="text-sm text-foreground">
            As compras e listas da família já aparecem para você, e as suas foram junto.
          </Text>
        </View>
      ) : null}

      {household ? (
        <ListGroup title="Família">
          <ListRow
            label={household.name}
            detail={
              isOwner
                ? alone
                  ? 'Você administra esta família · só você por enquanto'
                  : `Você administra esta família · ${memberCount} pessoas`
                : 'Você participa desta família'
            }
            onPress={isOwner ? () => setRenaming(true) : undefined}
          />
          {(members.data ?? []).map((member) => {
            const isMe = member.userId === user?.id;
            const canRemove = isOwner && !isMe && member.role !== 'owner';
            return (
              <ListRow
                key={member.userId}
                label={`${member.profile?.display_name ?? 'Membro'}${isMe ? ' (você)' : ''}`}
                detail={`Entrou em ${formatDate(member.joinedAt)}`}
                right={
                  <View className="flex-row items-center gap-2">
                    <Badge tone={member.role === 'owner' ? 'primary' : 'neutral'}>
                      {member.role === 'owner' ? 'Administrador' : 'Membro'}
                    </Badge>
                    {canRemove ? (
                      <Pressable
                        onPress={() => confirmRemove(member)}
                        disabled={removeMember.isPending}
                        accessibilityRole="button"
                        accessibilityLabel={`Remover ${member.profile?.display_name ?? 'membro'}`}
                        className="px-1 py-1">
                        <Text className="text-sm text-destructive">Remover</Text>
                      </Pressable>
                    ) : null}
                  </View>
                }
              />
            );
          })}
          {removeMember.error ? (
            <View className="p-4">
              <ErrorNote error={removeMember.error} />
            </View>
          ) : null}
          <View className="flex-row flex-wrap gap-2 p-4">
            {isOwner ? (
              <Button variant="outline" size="sm" onPress={() => setInviting(true)}>
                <Text>Convidar pessoas</Text>
              </Button>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onPress={confirmLeave}
                disabled={leaveHousehold.isPending}>
                <Text>{leaveHousehold.isPending ? 'Saindo…' : 'Sair da família'}</Text>
              </Button>
            )}
          </View>
          {leaveHousehold.error ? (
            <View className="px-4 pb-4">
              <ErrorNote error={leaveHousehold.error} />
            </View>
          ) : null}
        </ListGroup>
      ) : null}

      {household && alone && isOwner ? (
        <JoinHouseholdCard
          onJoined={(joined) => {
            setJoinedHousehold(joined);
            joinHousehold.reset();
          }}
          join={joinHousehold}
        />
      ) : null}

      <ListGroup title="Aparência">
        {APPEARANCE_OPTIONS.map((option) => {
          const selected = appearance === option.value;
          return (
            <Pressable
              key={option.value}
              onPress={() => setAppearance(option.value)}
              accessibilityRole="radio"
              accessibilityState={{ selected }}
              className="flex-row items-center gap-3 px-4 py-3 active:bg-accent">
              <Icon
                as={
                  option.value === 'light'
                    ? SunIcon
                    : option.value === 'dark'
                      ? MoonIcon
                      : SmartphoneIcon
                }
                size={18}
                className="text-muted-foreground"
              />
              <View className="flex-1 gap-0.5">
                <Text className="font-sans-medium text-base text-foreground">{option.label}</Text>
                <Text className="text-sm text-muted-foreground">{option.detail}</Text>
              </View>
              <View
                className={cn(
                  'size-6 items-center justify-center rounded-full border',
                  selected ? 'border-primary bg-primary' : 'border-border'
                )}>
                {selected ? (
                  <Icon as={CheckIcon} size={14} className="text-primary-foreground" />
                ) : null}
              </View>
            </Pressable>
          );
        })}
      </ListGroup>

      <Button variant="outline" onPress={confirmSignOut} className="self-start">
        <Text>Sair da conta</Text>
      </Button>

      {household && inviting ? (
        <InviteSheet household={household} onClose={() => setInviting(false)} />
      ) : null}
      {household && renaming ? (
        <RenameHouseholdSheet household={household} onClose={() => setRenaming(false)} />
      ) : null}
    </Screen>
  );
}

/* Join -------------------------------------------------------------------------------------------------- */

function JoinHouseholdCard({
  join,
  onJoined,
}: {
  join: ReturnType<typeof useJoinHousehold>;
  onJoined: (household: HouseholdRow) => void;
}) {
  const [code, setCode] = React.useState('');
  return (
    <ListGroup title="Entrar em uma família">
      <View className="gap-3 p-4">
        <Text className="text-sm text-muted-foreground">
          Alguém da sua casa já usa o app? Peça o código de convite para quem administra a família.
          Suas compras e listas vão junto com você.
        </Text>
        <Field
          label="Código de convite"
          value={code}
          onChangeText={(text) => setCode(text.toUpperCase())}
          autoCapitalize="characters"
          autoCorrect={false}
          maxLength={8}
          placeholder="ABCD2345"
        />
        <Button
          variant="secondary"
          className="self-start"
          disabled={code.trim().length !== 8 || join.isPending}
          onPress={() =>
            join
              .mutateAsync(code)
              .then((household) => {
                setCode('');
                onJoined(household);
              })
              .catch(() => {})
          }>
          <Text>{join.isPending ? 'Entrando…' : 'Entrar na família'}</Text>
        </Button>
        {join.error ? <ErrorNote error={join.error} /> : null}
      </View>
    </ListGroup>
  );
}

/* Invite -------------------------------------------------------------------------------------------- */

function InviteSheet({ household, onClose }: { household: HouseholdRow; onClose: () => void }) {
  const rename = useRenameHousehold();
  const createInvite = useCreateInvite(household.id);
  const needsName = household.name === DEFAULT_HOUSEHOLD_NAME;
  const [name, setName] = React.useState(needsName ? '' : household.name);

  async function generate() {
    try {
      if (name.trim() !== household.name) {
        await rename.mutateAsync({ householdId: household.id, name });
      }
      await createInvite.mutateAsync();
    } catch {
      // Errors render below.
    }
  }

  async function share(code: string, expiresAt: string) {
    await Share.share({
      message: `Entre na família "${name.trim()}" no Smart Compras com o código ${code} (vale até ${formatDateTime(expiresAt)}).`,
    });
  }

  return (
    <Sheet
      visible
      onClose={onClose}
      title="Convidar pessoas"
      description="Quem entrar vê as compras e listas da família e contribui com as próprias notas. O código vale por 7 dias, para uma pessoa.">
      {createInvite.data ? (
        <View className="gap-3">
          <View className="items-center gap-1 rounded-xl bg-secondary p-4">
            <Text className="text-xs text-muted-foreground">Código de {name.trim()}</Text>
            <Text className="font-sans-bold text-3xl tracking-widest text-foreground" selectable>
              {createInvite.data.code}
            </Text>
            <Text className="text-xs text-muted-foreground">
              Vale até {formatDateTime(createInvite.data.expiresAt)}
            </Text>
          </View>
          <Button onPress={() => share(createInvite.data!.code, createInvite.data!.expiresAt)}>
            <Text>Compartilhar código</Text>
          </Button>
          <Button variant="ghost" onPress={onClose}>
            <Text>Fechar</Text>
          </Button>
        </View>
      ) : (
        <View className="gap-3">
          <Field
            label="Nome da família"
            value={name}
            onChangeText={setName}
            placeholder="Família Vilela"
            autoFocus={needsName}
            maxLength={60}
            hint={
              needsName
                ? 'Dê um nome antes de convidar: é assim que a família aparece para quem entrar.'
                : 'Pode ajustar o nome antes de gerar o código.'
            }
          />
          {rename.error ? <ErrorNote error={rename.error} /> : null}
          {createInvite.error ? <ErrorNote error={createInvite.error} /> : null}
          <Button
            onPress={generate}
            disabled={name.trim().length < 2 || rename.isPending || createInvite.isPending}>
            <Text>
              {rename.isPending || createInvite.isPending ? 'Gerando…' : 'Gerar código de convite'}
            </Text>
          </Button>
        </View>
      )}
    </Sheet>
  );
}

/* Rename ------------------------------------------------------------------------------------------- */

function RenameHouseholdSheet({
  household,
  onClose,
}: {
  household: HouseholdRow;
  onClose: () => void;
}) {
  const rename = useRenameHousehold();
  const [name, setName] = React.useState(household.name);
  return (
    <Sheet visible onClose={onClose} title="Nome da família">
      <View className="gap-3">
        <Field
          label="Nome"
          value={name}
          onChangeText={setName}
          autoFocus
          maxLength={60}
          returnKeyType="done"
          onSubmitEditing={() =>
            rename.mutateAsync({ householdId: household.id, name }).then(onClose).catch(() => {})
          }
        />
        {rename.error ? <ErrorNote error={rename.error} /> : null}
        <Button
          onPress={() =>
            rename.mutateAsync({ householdId: household.id, name }).then(onClose).catch(() => {})
          }
          disabled={name.trim().length < 2 || rename.isPending}>
          <Text>{rename.isPending ? 'Salvando…' : 'Salvar'}</Text>
        </Button>
      </View>
    </Sheet>
  );
}
