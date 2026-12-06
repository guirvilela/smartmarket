import { router, useLocalSearchParams } from 'expo-router';
import { XIcon } from 'lucide-react-native';
import * as React from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview';

import { Badge, ErrorNote } from '@/components/feedback';
import { ListGroup, ListRow } from '@/components/list-group';
import { Price } from '@/components/price';
import { Screen } from '@/components/screen';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { Text } from '@/components/ui/text';
import {
  consultationUrl,
  FiscalError,
  isAllowedNavigation,
  parseMgReceiptHtml,
  parseNfceQrCode,
  portalOf,
  type NfceQrCode,
  type Receipt,
} from '@/features/fiscal';
import { useCurrentHousehold } from '@/features/households/api';
import { useImportReceipt } from '@/features/purchases/api';
import {
  parseWebViewMessage,
  portalPhase,
  RECEIPT_CAPTURE_MESSAGE,
  RECEIPT_CAPTURE_NOW_SCRIPT,
  RECEIPT_CAPTURE_SCRIPT,
  type PageStateMessage,
} from '@/features/purchases/receipt-capture';
import { formatCnpj, formatDateTime, formatQuantity, titleCase } from '@/lib/format';
import { THEME } from '@/lib/theme';

type Step =
  | { kind: 'portal' }
  | { kind: 'review'; receipt: Receipt; html: string }
  | { kind: 'error'; error: unknown };

export default function ImportScreen() {
  const { qr } = useLocalSearchParams<{ qr?: string }>();
  const qrCode = React.useMemo<NfceQrCode | null>(() => {
    try {
      return parseNfceQrCode(qr);
    } catch {
      return null;
    }
  }, [qr]);

  if (!qrCode) {
    return (
      <Screen className="justify-center">
        <ErrorNote
          error={
            new FiscalError(
              'QR_CODE_LAYOUT',
              'Não recebemos um QR Code válido. Volte e leia a nota de novo.'
            )
          }
        />
        <Button variant="outline" className="self-start" onPress={() => router.back()}>
          <Text>Voltar</Text>
        </Button>
      </Screen>
    );
  }
  return <ImportFlow qrCode={qrCode} />;
}

function ImportFlow({ qrCode }: { qrCode: NfceQrCode }) {
  const insets = useSafeAreaInsets();
  const { household } = useCurrentHousehold();
  const importReceipt = useImportReceipt();
  // WebView<P> intersects its props with P; "object" keeps them intact (the default "undefined" collapses them to never).
  const webViewRef = React.useRef<WebView<object>>(null);
  const [step, setStep] = React.useState<Step>({ kind: 'portal' });
  const [pageState, setPageState] = React.useState<PageStateMessage | null>(null);
  const [elapsedMs, setElapsedMs] = React.useState(0);
  const [blockedHost, setBlockedHost] = React.useState<string | null>(null);

  React.useEffect(() => {
    const startedAt = Date.now();
    const timer = setInterval(() => setElapsedMs(Date.now() - startedAt), 1000);
    return () => clearInterval(timer);
  }, []);
  const phase = portalPhase(pageState, elapsedMs);

  const portal = React.useMemo(() => portalOf(qrCode.accessKey.uf), [qrCode]);
  const url = React.useMemo(
    () => consultationUrl(portal, qrCode.environment, qrCode.payload),
    [portal, qrCode]
  );

  const handleMessage = React.useCallback(
    (event: WebViewMessageEvent) => {
      const message = parseWebViewMessage(event.nativeEvent.data);
      if (!message) return;
      if (message.type === RECEIPT_CAPTURE_MESSAGE) {
        try {
          const receipt = parseMgReceiptHtml(message.html, { expectedAccessKey: qrCode.accessKey });
          setStep({ kind: 'review', receipt, html: message.html });
        } catch (error) {
          if (error instanceof FiscalError && error.code === 'HTML_NOT_A_RECEIPT') {
            return; // The page is not showing the receipt yet; keep waiting.
          }
          setStep({ kind: 'error', error });
        }
      } else {
        setPageState(message);
      }
    },
    [qrCode]
  );

  async function save(receipt: Receipt, html: string) {
    if (!household) return;
    try {
      const result = await importReceipt.mutateAsync({
        householdId: household.id,
        receipt,
        qrCode,
        documentHtml: html,
        source: 'HTML_MG',
      });
      router.replace({
        pathname: '/purchases/[id]',
        params: { id: result.invoice_id, imported: result.already_imported ? 'existing' : 'new' },
      });
    } catch {
      // The mutation exposes the error; it is rendered below the summary.
    }
  }

  if (step.kind === 'review') {
    return (
      <ReviewStep
        receipt={step.receipt}
        saving={importReceipt.isPending}
        error={importReceipt.error}
        onSave={() => save(step.receipt, step.html)}
        onBack={() => setStep({ kind: 'portal' })}
      />
    );
  }

  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <View className="flex-row items-center justify-between border-b border-border px-4 py-3">
        <View className="flex-1 gap-0.5">
          <Text className="font-sans-semibold text-base text-foreground">
            {phase === 'needs-person'
              ? 'O portal pediu uma verificação'
              : 'Lendo a nota no portal da SEFAZ'}
          </Text>
          <Text className="text-xs text-muted-foreground" numberOfLines={2}>
            {phase === 'needs-person'
              ? 'Marque a caixa da Cloudflare e toque em "Visualizar". Esse passo é do portal, não do app.'
              : phase === 'reading'
                ? 'Verificação concluída. Abrindo a nota e lendo os itens…'
                : 'Isso leva alguns segundos. A nota fica no portal da SEFAZ ' +
                  qrCode.accessKey.uf +
                  '.'}
          </Text>
        </View>
        <Pressable
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Fechar"
          className="size-10 items-center justify-center rounded-full">
          <Icon as={XIcon} size={22} className="text-foreground" />
        </Pressable>
      </View>

      {step.kind === 'error' ? (
        <View className="gap-3 p-4">
          <ErrorNote error={step.error} />
          <View className="flex-row gap-2">
            <Button size="sm" onPress={() => setStep({ kind: 'portal' })}>
              <Text>Tentar de novo</Text>
            </Button>
            <Button size="sm" variant="ghost" onPress={() => router.back()}>
              <Text>Cancelar</Text>
            </Button>
          </View>
        </View>
      ) : null}

      <WebView
        ref={webViewRef}
        source={{ uri: url }}
        style={{ flex: 1, backgroundColor: 'transparent' }}
        originWhitelist={['https://*', 'http://*']}
        onShouldStartLoadWithRequest={(request: WebViewNavigation) => {
          const allowed = isAllowedNavigation(portal, request.url);
          if (!allowed) {
            setBlockedHost(request.url.replace(/^[a-z]+:\/\/([^/]+).*$/i, '$1'));
          }
          return allowed;
        }}
        injectedJavaScript={RECEIPT_CAPTURE_SCRIPT}
        onMessage={handleMessage}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        allowsBackForwardNavigationGestures={false}
        startInLoadingState
        renderLoading={() => (
          <View className="absolute inset-0 items-center justify-center bg-background">
            <ActivityIndicator color={THEME.light.primary} />
          </View>
        )}
      />

      <View
        className="gap-2 border-t border-border px-4 py-3"
        style={{ paddingBottom: insets.bottom + 12 }}>
        {blockedHost ? (
          <Text className="text-xs text-muted-foreground">
            Navegação para {blockedHost} bloqueada: o app só abre o portal oficial da SEFAZ.
          </Text>
        ) : null}
        <Button
          variant="outline"
          onPress={() => webViewRef.current?.injectJavaScript(RECEIPT_CAPTURE_NOW_SCRIPT)}>
          <Text>Já estou vendo a nota</Text>
        </Button>
      </View>
    </View>
  );
}

function ReviewStep({
  receipt,
  saving,
  error,
  onSave,
  onBack,
}: {
  receipt: Receipt;
  saving: boolean;
  error: unknown;
  onSave: () => void;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const storeName = receipt.store.legalName
    ? titleCase(receipt.store.legalName)
    : `CNPJ ${formatCnpj(receipt.store.cnpj)}`;
  return (
    <View className="flex-1 bg-background" style={{ paddingTop: insets.top }}>
      <ScrollView contentContainerClassName="gap-5 px-5 pb-6 pt-4">
        <View className="gap-1">
          <Text className="text-sm text-muted-foreground">Confira antes de salvar</Text>
          <Text className="font-sans-bold text-2xl tracking-tight text-foreground">
            {storeName}
          </Text>
          <Text className="text-sm text-muted-foreground">
            {receipt.issuedAt ? formatDateTime(receipt.issuedAt) : 'Data de emissão não encontrada'}
            {receipt.store.city
              ? ` · ${titleCase(receipt.store.city)}${receipt.store.uf ? `-${receipt.store.uf}` : ''}`
              : ''}
          </Text>
        </View>

        <View className="flex-row items-end justify-between rounded-xl border border-border bg-card p-4">
          <View className="gap-0.5">
            <Text className="text-sm text-muted-foreground">Total da nota</Text>
            <Text className="text-xs text-muted-foreground">
              {receipt.items.length} {receipt.items.length === 1 ? 'item' : 'itens'}
              {receipt.discountAmount > 0
                ? ` · desconto de R$ ${receipt.discountAmount.toFixed(2).replace('.', ',')}`
                : ''}
            </Text>
          </View>
          <Price value={receipt.totalAmount} size="lg" />
        </View>

        {receipt.warnings.length > 0 ? (
          <View className="gap-1 rounded-xl bg-attention/10 p-3">
            {receipt.warnings.map((warning) => (
              <Text key={warning} className="text-sm text-foreground">
                {warning}
              </Text>
            ))}
          </View>
        ) : null}

        <ListGroup title="Itens">
          {receipt.items.map((item) => (
            <ListRow
              key={item.lineNumber}
              label={titleCase(item.description)}
              detail={`${formatQuantity(item.quantity, item.unit)}${item.storeCode ? ` · cód. ${item.storeCode}` : ''}`}
              right={<Price value={item.totalAmount} size="sm" />}
            />
          ))}
        </ListGroup>

        {receipt.consumerIdentified ? (
          <View className="flex-row items-center gap-2">
            <Badge tone="neutral">Dados do consumidor removidos</Badge>
            <Text className="flex-1 text-xs text-muted-foreground">
              CPF e nome não são guardados.
            </Text>
          </View>
        ) : null}

        {error ? <ErrorNote error={error} /> : null}
      </ScrollView>

      <View
        className="flex-row gap-2 border-t border-border px-5 py-3"
        style={{ paddingBottom: insets.bottom + 12 }}>
        <Button variant="ghost" onPress={onBack} disabled={saving}>
          <Text>Voltar</Text>
        </Button>
        <Button className="flex-1" size="lg" onPress={onSave} disabled={saving}>
          <Text>{saving ? 'Salvando…' : 'Salvar compra'}</Text>
        </Button>
      </View>
    </View>
  );
}
