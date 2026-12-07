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

## Por que existe uma verificação (Turnstile) e o que o app faz com ela

O portal da SEFAZ-MG protege a consulta com um desafio da Cloudflare seguido do botão "Visualizar". Esse
controle é do estado: não há API, chave ou convênio público que o dispense para uma consulta de consumidor,
e serviços de "resolução de captcha" violam os termos do portal e a regra do projeto. O que o app faz:

- Abre o portal oficial dentro do app (WebView restrita aos hosts da UF e da Cloudflare).
- Deixa a Cloudflare decidir sozinha. Na maioria dos celulares ela aprova sem interação; quando aprova,
  preenche o campo `cf-turnstile-response` e o script injetado clica em "Visualizar" pela pessoa. O botão
  fica escondido dentro do cartão do app (só o widget aparece); "Mostrar o portal completo" revela a página
  inteira, botão incluído, para quando algo sair do roteiro.
- Se a Cloudflare exigir a caixa interativa, o cabeçalho passa a instruir a pessoa depois de 8 s; o app
  nunca marca a caixa.
- Quando a tabela de itens aparece, o HTML é lido, revisado pela pessoa e importado.

Alternativas sem o portal: XML da nota enviado pelo supermercado (importação planejada) e cadastro pela
chave de acesso sem preços. Caminhos com certificado digital (Distribuição de DF-e) cobrem NF-e, não a
NFC-e de consumidor, pelo que se sabe; a confirmar se algum dia fizer sentido.

Observação de teste: emuladores antigos (WebView Chrome 83, imagem Android 11) ficam presos em
"Verifying…"; use um celular atual ou uma imagem Android 15.

## A página da nota em MG (validada com uma nota real em 06/12/2026)

Fixture: `apps/mobile/src/features/fiscal/__fixtures__/mg-real-receipt.html` (página real do portal, com o
CPF do consumidor trocado pelo valor de teste 123.456.789-09 e o `javax.faces.ViewState` substituído). O que
o parser lê e de onde:

| Dado | Onde está na página |
| --- | --- |
| Emitente | `<th class="text-uppercase"><h4><b>RAZÃO SOCIAL (NOME FANTASIA)</b></h4></th>`; o parêntese final vira `tradeName` |
| CNPJ e IE | `CNPJ: 21414958002061 -, Inscrição Estadual: 5962831452090` (texto de um `<td>`) |
| Endereço | uma linha `LOGRADOURO, NÚMERO, BAIRRO, <IBGE> - CIDADE, UF`, separada em campos |
| Itens | `<tbody id="myTable">`: `<h7>DESCRIÇÃO</h7>(Código: N)`, `Qtde total de ítens: 0.8850`, `UN: KG`, `Valor total R$: R$ 6,19` (sem preço unitário nem GTIN) |
| Totais | bloco `<strong>Valor total R$</strong>` / `<strong>Valor pago R$</strong>` com **ponto decimal** (`97.69`) |
| Emissão | tabela com cabeçalho `Modelo \| Série \| Número \| Data Emissão` e a célula `06/12/2026 09:22:47` na mesma coluna |
| Chave de acesso | com pontuação fiscal: `31-26/12-21.414.958/0020-61-65-002-000.728.458-140.744.1812` (qualquer sequência com 44 dígitos é testada pelo DV) |
| Consumidor | painel "Consumidor" com tabela `Nome / Razão Social \| CPF \| UF`; o CPF vem como 11 dígitos sem pontuação |

Redação antes do upload (`redactPersonalData`): todas as células da tabela do painel "Consumidor" são
apagadas; CPFs com rótulo, CPFs formatados fora de números fiscais maiores e números de 11 dígitos com
dígitos verificadores de CPF também. O trecho `000.728.458-14` da chave parece um CPF formatado e é
preservado pela regra de contexto. O parser confere a soma dos itens com o total impresso (`97.69`) e
rejeita a página se divergirem.
