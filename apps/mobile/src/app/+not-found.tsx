import { Link, Stack } from 'expo-router';
import { View } from 'react-native';

import { Button } from '@/components/ui/button';
import { Text } from '@/components/ui/text';

export default function NotFoundScreen() {
  return (
    <>
      <Stack.Screen options={{ title: 'Página não encontrada' }} />
      <View className="flex-1 items-start justify-center gap-4 bg-background px-6">
        <Text variant="h3">Essa tela não existe.</Text>
        <Text variant="muted">O endereço pode ter mudado ou o link estar incompleto.</Text>
        <Link href="/" asChild>
          <Button>
            <Text>Voltar ao início</Text>
          </Button>
        </Link>
      </View>
    </>
  );
}
