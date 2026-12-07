import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { router } from 'expo-router';
import { XIcon } from 'lucide-react-native';
import * as React from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import { FiscalError, importMethods, parseNfceQrCode, portalOf, UF_NAMES } from '@/features/fiscal';
import { goBackOrHome } from '@/lib/navigation';

export default function ScanScreen() {
  const insets = useSafeAreaInsets();
  const [permission, requestPermission] = useCameraPermissions();
  const [message, setMessage] = React.useState<string | null>(null);
  const lockedRef = React.useRef(false);

  const handleScanned = React.useCallback(({ data }: BarcodeScanningResult) => {
    if (lockedRef.current) return;
    lockedRef.current = true;
    try {
      const qrCode = parseNfceQrCode(data);
      const portal = portalOf(qrCode.accessKey.uf);
      if (!importMethods(portal).includes('ASSISTED_WEBVIEW')) {
        setMessage(
          `Esta nota é de ${UF_NAMES[qrCode.accessKey.uf]}. Por enquanto a leitura pela tela da SEFAZ só funciona para Minas Gerais; a importação por XML chega em seguida.`
        );
        return;
      }
      router.replace({ pathname: '/import', params: { qr: data } });
    } catch (error) {
      setMessage(
        error instanceof FiscalError
          ? error.message
          : 'Não deu para ler este QR Code. Tente de novo.'
      );
    }
  }, []);

  function scanAgain() {
    setMessage(null);
    lockedRef.current = false;
  }

  if (!permission) {
    return <Screen />;
  }

  if (!permission.granted) {
    return (
      <Screen className="justify-center">
        <View className="gap-3">
          <Text className="font-sans-bold text-2xl text-foreground">Precisamos da câmera</Text>
          <Text className="text-muted-foreground">
            A câmera é usada apenas para ler o QR Code impresso no cupom fiscal. Nenhuma imagem é
            guardada.
          </Text>
          <View className="flex-row gap-2 pt-2">
            <Button onPress={() => requestPermission()}>
              <Text>Permitir câmera</Text>
            </Button>
            <Button variant="ghost" onPress={goBackOrHome}>
              <Text>Agora não</Text>
            </Button>
          </View>
        </View>
      </Screen>
    );
  }

  return (
    <View className="flex-1 bg-black">
      <CameraView
        style={{ flex: 1 }}
        facing="back"
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
        onBarcodeScanned={message ? undefined : handleScanned}
      />
      <View
        className="absolute inset-0 justify-between"
        style={{ paddingTop: insets.top + 12, paddingBottom: insets.bottom + 24 }}>
        <View className="flex-row items-center justify-between px-5">
          <Text className="font-sans-semibold text-lg text-white">Escanear nota</Text>
          <Pressable
            onPress={goBackOrHome}
            accessibilityRole="button"
            accessibilityLabel="Fechar"
            className="size-10 items-center justify-center rounded-full bg-black/50">
            <Icon as={XIcon} size={22} className="text-white" />
          </Pressable>
        </View>

        <View className="items-center">
          <View className="size-64 rounded-3xl border-2 border-white/80" />
        </View>

        <View className="gap-3 px-5">
          {message ? (
            <View className="gap-3 rounded-xl bg-card p-4">
              <Text className="text-foreground">{message}</Text>
              <View className="flex-row gap-2">
                <Button size="sm" onPress={scanAgain}>
                  <Text>Ler de novo</Text>
                </Button>
                <Button size="sm" variant="ghost" onPress={goBackOrHome}>
                  <Text>Fechar</Text>
                </Button>
              </View>
            </View>
          ) : (
            <Text className="text-center text-white/90">
              Aponte para o QR Code impresso no fim do cupom fiscal (NFC-e).
            </Text>
          )}
        </View>
      </View>
    </View>
  );
}
