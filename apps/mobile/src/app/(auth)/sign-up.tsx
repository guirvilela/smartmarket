import { Link, router } from 'expo-router';
import * as React from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { ErrorNote } from '@/components/feedback';
import { Field } from '@/components/field';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useAuthSession } from '@/features/auth/auth-session';

export default function SignUpScreen() {
  const { signUp } = useAuthSession();
  const [displayName, setDisplayName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<unknown>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [confirmationSent, setConfirmationSent] = React.useState(false);

  const canSubmit =
    displayName.trim().length >= 2 &&
    email.trim().length > 3 &&
    password.length >= 8 &&
    !submitting;

  async function submit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await signUp(email, password, displayName);
      if (result.needsEmailConfirmation) {
        setConfirmationSent(true);
      }
    } catch (cause) {
      setError(cause);
    } finally {
      setSubmitting(false);
    }
  }

  if (confirmationSent) {
    return (
      <Screen className="justify-center">
        <View className="gap-3">
          <Text className="font-sans-bold text-3xl tracking-tight text-foreground">
            Confirme seu e-mail
          </Text>
          <Text className="text-base text-muted-foreground">
            Enviamos um link para {email.trim()}. Abra o e-mail, confirme e volte aqui para entrar.
          </Text>
          <Button size="lg" onPress={() => router.replace('/sign-in')} className="mt-2 self-start">
            <Text>Ir para o login</Text>
          </Button>
        </View>
      </Screen>
    );
  }

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen className="justify-center">
        <View className="gap-2 pb-2">
          <Text className="font-sans-bold text-3xl tracking-tight text-foreground">
            Criar conta
          </Text>
          <Text className="text-base text-muted-foreground">
            Sua família ganha um espaço próprio; depois você convida quem mora com você.
          </Text>
        </View>

        <View className="gap-4">
          <Field
            label="Como quer ser chamado"
            value={displayName}
            onChangeText={setDisplayName}
            autoComplete="name"
            returnKeyType="next"
          />
          <Field
            label="E-mail"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            textContentType="emailAddress"
            returnKeyType="next"
          />
          <Field
            label="Senha"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            hint="Mínimo de 8 caracteres"
            returnKeyType="go"
            onSubmitEditing={submit}
          />
          {error ? <ErrorNote error={error} /> : null}
          <Button size="lg" onPress={submit} disabled={!canSubmit}>
            <Text>{submitting ? 'Criando…' : 'Criar conta'}</Text>
          </Button>
        </View>

        <View className="flex-row items-center justify-center gap-1 pt-4">
          <Text className="text-muted-foreground">Já tem conta?</Text>
          <Link href="/sign-in" asChild>
            <Button variant="link" size="sm">
              <Text>Entrar</Text>
            </Button>
          </Link>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
