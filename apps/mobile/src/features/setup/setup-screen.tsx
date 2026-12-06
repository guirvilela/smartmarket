import { View } from 'react-native';

import { Screen } from '@/components/screen';
import { Text } from '@/components/ui/text';

/** Shown when the app starts without Supabase credentials in the environment. */
export function SetupScreen() {
  return (
    <Screen>
      <View className="gap-2">
        <Text className="font-sans-bold text-3xl tracking-tight text-foreground">
          Smart Compras
        </Text>
        <Text className="text-muted-foreground">
          O app ainda não está conectado a um projeto Supabase.
        </Text>
      </View>
      <View className="gap-3 rounded-xl border border-border bg-card p-4">
        <Text className="font-sans-semibold text-foreground">Como configurar</Text>
        <Text className="text-sm text-foreground">
          1. Copie apps/mobile/.env.example para apps/mobile/.env.
        </Text>
        <Text className="text-sm text-foreground">
          2. Preencha EXPO_PUBLIC_SUPABASE_URL e EXPO_PUBLIC_SUPABASE_ANON_KEY com os valores de
          Project Settings › API no painel do Supabase.
        </Text>
        <Text className="text-sm text-foreground">
          3. Reinicie o servidor de desenvolvimento (npm start) para recarregar o .env.
        </Text>
        <Text className="text-xs text-muted-foreground">
          Guia completo em docs/supabase-setup.md.
        </Text>
      </View>
    </Screen>
  );
}
