# QR Code da NFC-e: leitura e estratégia por UF

Implementado em `apps/mobile/src/features/fiscal` (TypeScript; a versão Java original está na tag `java-api-archive`). Fonte: Manual de Especificações Técnicas do DANFE
NFC-e e QR Code, versão 6.0 (março/2025), leiautes 2.00 e 3.00; lista "URL por UF utilizada QR Code" do
Portal Nacional da NFC-e (nfce.encat.org), lida em 05/12/2026.

## Chave de acesso

44 dígitos: `cUF(2) AAMM(4) CNPJ(14) mod(2) série(3) nNF(9) tpEmis(1) cNF(8) cDV(1)`. `AccessKey` só existe
válida: UF conhecida, mês 01-12, modelo 55 ou 65 e dígito verificador módulo 11 (pesos 2 a 9 da direita para
a esquerda; restos 0 e 1 viram 0). Espaços, pontos e traços de chaves formatadas são ignorados na entrada.

Observação: a chave do exemplo hipotético do manual (`2817...0824`) não passa no módulo 11 (o DV correto
seria 8); os testes usam a versão corrigida. Chaves reais (MG, e exemplos públicos da NF-e) validam.

## Leiautes aceitos

| Versão | Emissão | Campos (`p=` separados por `\|`) |
|---|---|---|
| 2 | online | `chNFe\|2\|tpAmb\|cIdToken\|cHashQRCode` |
| 2 | contingência offline | `chNFe\|2\|tpAmb\|diaEmi\|vNF\|digVal(hex)\|cIdToken\|cHashQRCode` |
| 3 | online | `chNFe\|3\|tpAmb` |
| 3 | contingência offline | `chNFe\|3\|tpAmb\|diaEmi\|vNF\|tpIdDest\|idDest\|assinatura` |

- O conteúdo pode ser a URL completa (com `|` cru ou `%7C`) ou só o payload.
- `+` dentro do parâmetro é preservado (faz parte da assinatura Base64 da versão 3), ao contrário da
  decodificação padrão de formulários.
- Leiaute 1.00 (`chNFe=...&nVersao=100`) é recusado com `QR_CODE_VERSION_UNSUPPORTED`.
- Modelo 55 (NF-e) é recusado com `QR_CODE_NOT_NFCE`.
- Homologação (`tpAmb=2`) é aceita e sinalizada; a decisão de recusar notas sem valor fiscal fica para a
  importação (Task 6).

Erros saem como problem+json 400 com `code` estável (`ACCESS_KEY_*`, `QR_CODE_*`) e `detail` em pt-BR.

## Portais por UF e allowlist

`UfPortalRegistry` guarda, para cada uma das 27 UFs, a URL oficial de consulta (produção e, quando existe,
homologação) e hosts alternativos já vistos em QR Codes. Regras:

1. O app **nunca abre a URL impressa no QR Code**. A API devolve `consultation.portalUrl`, montada a partir
   do registro com o payload codificado, e `qrCodeHostRecognized` indicando se o host impresso é conhecido.
2. A WebView do app só pode navegar em hosts do registro da UF (allowlist), além dos domínios do Cloudflare
   Turnstile necessários ao desafio.
3. `importMethods` informa o que está disponível: `ASSISTED_WEBVIEW` só onde existe parser de HTML (MG, por
   enquanto); as demais UFs oferecem `XML_UPLOAD` e `MANUAL`.

AM e MA não constavam na página do ENCAT na data da leitura; suas URLs vêm da documentação das respectivas
SEFAZ e devem ser confirmadas no primeiro QR Code real dessas UFs.

## No app

`parseNfceQrCode(texto)` roda no scanner: valida e decide o fluxo. Para UFs com parser de HTML (MG), o app
abre `consultationUrl(portal, ambiente, payload)` em uma WebView restrita por `isAllowedNavigation`
(hosts do portal + `challenges.cloudflare.com`), o usuário conclui a verificação e toca em "Visualizar",
e o HTML capturado passa por `parseMgReceiptHtml` antes de ir para a função `import_invoice` do banco,
que valida de novo a chave (DV módulo 11 em SQL), o CNPJ contra a chave e a soma dos itens.
