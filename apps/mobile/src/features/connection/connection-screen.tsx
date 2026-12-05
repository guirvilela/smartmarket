import { useQueryClient } from '@tanstack/react-query';
import { useColorScheme } from 'nativewind';
import * as React from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useAuthSession } from '@/features/auth/auth-session';
import { useApiHealth, useMe } from '@/features/identity/api';
import { ApiError } from '@/lib/api';
import { env } from '@/lib/config/env';

/**
 * Developer-facing screen used while the product screens are being built: proves the app reaches
 * the API (public health probe) and shows how the API answers an authenticated call (/api/v1/me)
 * with the current session.
 */
export function ConnectionScreen() {
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { colorScheme, toggleColorScheme } = useColorScheme();
  const session = useAuthSession();
  const health = useApiHealth();
  const me = useMe();

  const refresh = () => {
    queryClient.invalidateQueries();
  };

  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-8 px-6"
      contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }}>
      <View className="gap-1">
        <Text className="font-sans-bold text-4xl tracking-tight text-foreground">
          Smart Compras
        </Text>
        <Text variant="muted">Verificação de conexão com a API</Text>
      </View>

      <Section title="Servidor">
        <Row label="Endereço" value={env.apiUrl} />
        <Row
          label="Estado"
          value={describeHealth(health)}
          tone={health.isError ? 'bad' : health.data ? 'good' : 'neutral'}
        />
      </Section>

      <Section title="Sessão">
        <Row label="Login" value={describeSession(session.status)} />
        <Row
          label="GET /api/v1/me"
          value={describeMe(me)}
          tone={me.isSuccess ? 'good' : me.isError ? 'warn' : 'neutral'}
        />
        {me.error instanceof ApiError && me.error.requestId ? (
          <Row label="Request id" value={me.error.requestId} />
        ) : null}
      </Section>

      <View className="flex-row gap-3">
        <Button onPress={refresh} disabled={health.isFetching || me.isFetching}>
          <Text>Verificar de novo</Text>
        </Button>
        <Button variant="outline" onPress={toggleColorScheme}>
          <Text>{colorScheme === 'dark' ? 'Tema claro' : 'Tema escuro'}</Text>
        </Button>
      </View>
    </ScrollView>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View className="gap-3">
      <Text className="font-sans-bold text-lg">{title}</Text>
      <View className="gap-3 rounded-lg border border-border bg-card p-4">{children}</View>
    </View>
  );
}

type Tone = 'neutral' | 'good' | 'warn' | 'bad';

const TONE_CLASS: Record<Tone, string> = {
  neutral: 'text-foreground',
  good: 'text-primary',
  warn: 'text-muted-foreground',
  bad: 'text-destructive',
};

function Row({ label, value, tone = 'neutral' }: { label: string; value: string; tone?: Tone }) {
  return (
    <View className="gap-0.5">
      <Text variant="muted">{label}</Text>
      <Text className={`font-sans-medium ${TONE_CLASS[tone]}`} selectable>
        {value}
      </Text>
    </View>
  );
}

function describeHealth(health: ReturnType<typeof useApiHealth>): string {
  if (health.isPending) return 'Consultando…';
  if (health.isError) return errorText(health.error);
  return health.data?.status === 'UP'
    ? 'Online'
    : `Respondeu ${health.data?.status ?? 'sem status'}`;
}

function describeSession(status: ReturnType<typeof useAuthSession>['status']): string {
  switch (status) {
    case 'loading':
      return 'Carregando…';
    case 'signed-in':
      return 'Conectado';
    case 'signed-out':
      return 'Nenhum usuário conectado (Firebase entra na Task 10)';
  }
}

function describeMe(me: ReturnType<typeof useMe>): string {
  if (me.isPending) return 'Consultando…';
  if (me.isError) {
    const error = me.error;
    if (error instanceof ApiError && error.status !== undefined) {
      return `${error.status}: ${error.message}`;
    }
    return errorText(error);
  }
  return `${me.data.uid}${me.data.email ? ` (${me.data.email})` : ''}`;
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message : 'Erro desconhecido';
}
