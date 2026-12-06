import { Link } from 'expo-router';
import * as React from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { ErrorNote } from '@/components/feedback';
import { Field } from '@/components/field';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';
import { useAuthSession } from '@/features/auth/auth-session';

export default function SignInScreen() {
  const { signInWithPassword } = useAuthSession();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [error, setError] = React.useState<unknown>(null);
  const [submitting, setSubmitting] = React.useState(false);

  const canSubmit = email.trim().length > 3 && password.length >= 8 && !submitting;

  async function submit() {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);
    try {
      await signInWithPassword(email, password);
    } catch (cause) {
      setError(cause);
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <KeyboardAvoidingView
      className="flex-1"
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen className="justify-center">
        <View className="gap-2 pb-2">
          <Text className="font-sans-bold text-4xl tracking-tight text-foreground">
            Smart Compras
          </Text>
          <Text className="text-base text-muted-foreground">
            Entre para ver suas compras e comparar preços.
          </Text>
        </View>

        <View className="gap-4">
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
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={submit}
            hint="Mínimo de 8 caracteres"
          />
          {error ? <ErrorNote error={error} /> : null}
          <Button size="lg" onPress={submit} disabled={!canSubmit}>
            <Text>{submitting ? 'Entrando…' : 'Entrar'}</Text>
          </Button>
        </View>

        <View className="flex-row items-center justify-center gap-1 pt-4">
          <Text className="text-muted-foreground">Ainda não tem conta?</Text>
          <Link href="/sign-up" asChild>
            <Button variant="link" size="sm">
              <Text>Criar conta</Text>
            </Button>
          </Link>
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
