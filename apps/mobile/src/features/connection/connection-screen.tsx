import { useColorScheme } from 'nativewind';
import * as React from 'react';
import { ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useAuthSession } from '@/features/auth/auth-session';
import { env } from '@/lib/config/env';

/**
 * Temporary first screen used while product screens are being built. It proves Supabase Auth is
 * configured and gives the user a working email/password session.
 */
export function ConnectionScreen() {
  const insets = useSafeAreaInsets();
  const { colorScheme, toggleColorScheme } = useColorScheme();
  const session = useAuthSession();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [authError, setAuthError] = React.useState<string | null>(null);
  const [authBusy, setAuthBusy] = React.useState(false);
  return (
    <ScrollView
      className="flex-1 bg-background"
      contentContainerClassName="gap-8 px-6"
      contentContainerStyle={{ paddingTop: insets.top + 24, paddingBottom: insets.bottom + 24 }}>
      <View className="gap-1">
        <Text className="font-sans-bold text-4xl tracking-tight text-foreground">
          Smart Compras
        </Text>
        <Text variant="muted">Sua conta e seus dados ficam no Supabase</Text>
      </View>

      <Section title="Supabase">
        <Row label="Projeto" value={env.supabaseUrl} />
        <Row label="Estado" value={session.status === 'loading' ? 'Conectando…' : 'Configurado'} tone="good" />
      </Section>

      <Section title="Sessão">
        <Row label="Login" value={describeSession(session.status)} />
        {session.status === 'signed-in' ? (
          <>
            <Row label="E-mail" value={session.email ?? 'Sem e-mail'} />
            <Button variant="outline" onPress={() => session.signOut()}>
              <Text>Sair</Text>
            </Button>
          </>
        ) : (
          <>
            <TextInput
              className="rounded-md border border-border bg-background px-3 py-3 text-foreground"
              autoCapitalize="none"
              keyboardType="email-address"
              onChangeText={setEmail}
              placeholder="E-mail"
              placeholderTextColor="#6B756D"
              value={email}
            />
            <TextInput
              className="rounded-md border border-border bg-background px-3 py-3 text-foreground"
              onChangeText={setPassword}
              placeholder="Senha"
              placeholderTextColor="#6B756D"
              secureTextEntry
              value={password}
            />
            {authError ? <Text className="text-destructive">{authError}</Text> : null}
            <View className="flex-row gap-3">
              <Button disabled={authBusy} onPress={() => authenticate('sign-in')}>
                <Text>Entrar</Text>
              </Button>
              <Button disabled={authBusy} variant="outline" onPress={() => authenticate('sign-up')}>
                <Text>Criar conta</Text>
              </Button>
            </View>
          </>
        )}
      </Section>

      <View className="flex-row gap-3">
        <Button variant="outline" onPress={toggleColorScheme}>
          <Text>{colorScheme === 'dark' ? 'Tema claro' : 'Tema escuro'}</Text>
        </Button>
      </View>
    </ScrollView>
  );

  async function authenticate(action: 'sign-in' | 'sign-up') {
    setAuthError(null);
    setAuthBusy(true);
    try {
      if (!email.trim() || password.length < 6) {
        throw new Error('Informe um e-mail e uma senha com pelo menos 6 caracteres.');
      }
      const needsConfirmation =
        action === 'sign-up' ? await session.signUp(email.trim(), password) : (await session.signIn(email.trim(), password), false);
      if (needsConfirmation) setAuthError('Confira seu e-mail para confirmar a conta.');
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Não foi possível autenticar.');
    } finally {
      setAuthBusy(false);
    }
  }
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

function describeSession(status: ReturnType<typeof useAuthSession>['status']): string {
  switch (status) {
    case 'loading':
      return 'Carregando…';
    case 'signed-in':
      return 'Conectado';
    case 'signed-out':
      return 'Nenhum usuário conectado';
  }
}
