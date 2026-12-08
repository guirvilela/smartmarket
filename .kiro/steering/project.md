---
inclusion: always
---
# Smart Compras: contexto do projeto (prompt de continuidade)

Este arquivo é o prompt de continuidade do projeto. Qualquer pessoa ou assistente que abrir este repositório
deve ler isto antes de trabalhar. Atualize a seção "Estado atual" ao concluir uma task.

## Forma de trabalho combinada

- O responsável (Guilherme) autorizou execução autônoma: não pedir aprovação a cada passo; perguntar só em
  decisões consequentes ou quando faltar insumo. Nunca executar nada malicioso ou destrutivo sem autorização.
- Commits pequenos e descritivos, em inglês, direto em `main`, com `git push origin main` ao fim de cada
  bloco de trabalho. Remote: `https://github.com/guirvilela/smartmarket.git`.
- Código, pacotes, nomes de arquivo, SQL e commits em inglês. Textos exibidos ao usuário e mensagens de
  erro (inclusive `raise exception` nas funções SQL) em pt-BR. Documentação em `docs/` em pt-BR.
- Antes de usar uma API do Expo/Supabase, confirmar a versão instalada (Expo 58 e supabase-js 2.120 mudam
  rápido; verificar em node_modules ou nos docs versionados, nunca de memória).
- Validar antes de declarar algo pronto: `npm run typecheck && npm run lint && npm test` em `apps/mobile`;
  migrações novas testadas em um PostgreSQL local antes de `supabase db push`.
- No Git Bash desta máquina `node` é um alias para `winpty node.exe` e falha com saída redirecionada: use
  `node.exe` em scripts.

## O produto

App mobile (Android primeiro) para registrar compras de supermercado lendo o QR Code da NFC-e, manter
histórico de preços por produto e comparar listas de compras entre supermercados. Fase 1 / MVP do documento
"Compras Inteligentes".

Escopo do MVP: auth (Supabase Auth: e-mail/senha agora, Google depois; biometria como bloqueio do app);
leitura de QR Code NFC-e; supermercados por CNPJ (BrasilAPI; nunca armazenar sócios/QSA); produtos com
matching determinístico (GTIN → código da loja → alias → nome exato → trigram pg_trgm com mesma variante e
mesma embalagem → cria produto; variantes ZERO/DIET/INTEGRAL etc. nunca se misturam; 1L ≠ 2L); histórico
de preços (append-only; preço unitário derivado = total/qtd marcado DERIVED; normalização por KG/L/UN);
histórico de compras; listas e comparação por supermercado informando cobertura (itens faltantes nunca
viram "mais barato"). Famílias (households): cada conta nasce com uma; vínculo por código de convite
(8 caracteres, 7 dias, uso único). **Nunca vincular por CPF/nome** (ADR-0003 explica).

Segurança (requisitos, não opcionais): RLS deny-by-default em todas as tabelas, `anon` sem privilégios;
escrita em catálogo, lojas, preços e compras só via funções `security definer` com `search_path = ''`;
allowlist de hosts na WebView (`UfPortalRegistry` em TS) e para chamadas externas (BrasilAPI); documentos
fiscais em bucket privado separado dos preços, com CPF/nome/e-mail removidos pelo app antes do upload;
LGPD (apagar compra; exclusão de conta pendente); nenhum dado pessoal em logs.

### Como a NFC-e é lida (PoC validada em MG)

QR real: `https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p=31261221414958002061650050005379711951134300%7C3%7C1`
(leiaute v3: `chave|3|tpAmb`, sem hash). O portal de MG exige Cloudflare Turnstile + botão "Visualizar"
(POST JSF) antes de mostrar a nota. Fluxo do app: `/scanner` (`expo-camera`, modal de tela cheia; a aba
central `(tabs)/scan` só redireciona para ele) → `parseNfceQrCode` → `/import?qr=` abre a URL oficial do
portal numa WebView (`react-native-webview`) emoldurada como cartão do app ("Confirme que é você"): o script
`RECEIPT_CAPTURE_SCRIPT` (`src/features/purchases/receipt-capture.ts`) esconde o cromo do portal **e o
botão "Visualizar"**, deixando visível só o widget do Turnstile, fixado (`position: fixed`, 300×65) no centro
de um quadro de 130 px (`PORTAL_FRAME_HEIGHT`); quando o portal emite `cf-turnstile-response`, o script
clica no botão escondido sozinho (**nunca contornar CAPTCHA**: o widget continua sendo resolvido pelo Cloudflare/pessoa);
instruções para interação manual só após `CHALLENGE_PATIENCE_MS` (8 s); botão "Mostrar o portal completo"
(`FULL_PAGE_SCRIPT`) desfaz o recorte. Navegação do frame principal restrita a `isAllowedNavigation`
(hosts da UF + `challenges.cloudflare.com`); `originWhitelist` da WebView = `WEBVIEW_ORIGIN_WHITELIST`
(inclui `about:*`, `blob:*`, `data:*` porque o Turnstile cria frames `about:srcdoc`/`blob:` e sem isso fica
preso em "Verifying…"; esses esquemas só valem em sub-frames). Quando `#myTable` aparece o script envia o
HTML → `parseMgReceiptHtml` → tela de revisão → upload do HTML redigido para
`fiscal-documents/<família>/<chave>.html` → RPC `import_invoice` → detalhe da compra.

HTML da nota de MG, **validado com a página real** (fixture sanitizado
`src/features/fiscal/__fixtures__/mg-real-receipt.html`; o sintético `mg-synthetic-receipt.html` continua
cobrindo o leiaute com rótulos inline): itens em `<tbody id="myTable">` com `<h7>DESCRIÇÃO</h7>(Código: N)`,
`Qtde total de ítens: 0.8850`, `UN: KG`, `Valor total R$: R$ 6,19` (sem preço unitário nem GTIN); totais em
`<strong>Valor total R$</strong>`/`Valor pago R$` com **ponto decimal** (`97.69`); emissão numa tabela
`Modelo | Série | Número | Data Emissão`; chave com pontuação fiscal
(`31-26/12-21.414.958/0020-61-65-002-000.728.458-140.744.1812`); emitente `<th class="text-uppercase"><h4>`
"RAZÃO SOCIAL (NOME FANTASIA)"; endereço `LOGRADOURO, NÚMERO, BAIRRO, <IBGE> - CIDADE, UF`; consumidor num
painel com tabela `Nome / Razão Social | CPF | UF` e CPF em 11 dígitos sem pontuação (a redação apaga todas
as células desse painel e qualquer número de 11 dígitos com DV de CPF; detalhes em `docs/nfce-qr-code.md`).

## Stack e decisões (detalhes em docs/adr)

- Monorepo: `apps/mobile`, `supabase/`, `docs/`. **Sem backend próprio**: a API Java e `infrastructure/`
  foram removidas no pivô para Supabase (ADR-0003); o estado anterior está na tag `java-api-archive`.
- Backend: Supabase (PostgreSQL 17 gerenciado, Auth, Storage). Migrações em `supabase/migrations`
  (9 arquivos: extensões e helpers no schema `private`; identidade e famílias; lojas e catálogo; compras e
  preços; listas; bucket; view de preços por loja com nome/embalagem + `household_stores`; sugestões de
  lista; apelido de supermercado + papel admin; uma família por pessoa + visibilidade pessoal/família +
  fotos de produto; documentos seguem a nota). Funções públicas: `import_invoice(jsonb)`, `product_stats`,
  `household_summary`, `household_stores` (nome exibido + endereço), `compare_shopping_list`,
  `suggest_list_products`, `rename_store` (só admin), `create_household_invite` (só o owner, família com
  nome), `join_household` (leva compras/listas junto e apaga a família vazia), `leave_household`,
  `rename_household`, `set_product_image`, `enrich_store`. `invoices.visibility` e
  `shopping_lists.visibility` ('FAMILY' | 'PERSONAL'): RLS esconde o que é pessoal dos outros membros
  (`private.can_see_invoice`/`can_see_list`); `import_invoice` lê `visibility` do payload. **Nome de supermercado** = `coalesce(display_name, trade_name, legal_name)` em todas as
  funções/views; `display_name` é o apelido definido por um admin (`profiles.role = 'admin'`; o membro só
  pode alterar `display_name` do próprio perfil, nunca `role`, por privilégio de coluna). No app:
  `storeDisplayName`/`presentStoreName`/`formatStoreAddress` em `features/stores/naming.ts`. View
  `product_latest_store_prices`. Erros das funções: mensagem pt-BR + código estável em `hint`
  (`INVOICE_ALREADY_IMPORTED`, `INVOICE_TOTAL_MISMATCH`, `HOUSEHOLD_FORBIDDEN`, `INVITE_*`...), convertidos
  em `AppError` pelo app (`src/lib/supabase/errors.ts`).
- Mobile: **Expo SDK 58** (React Native 0.88), TypeScript estrito, Expo Router em `src/app` (grupos
  `(auth)` e `(tabs)`, `Stack.Protected` por sessão), NativeWind v4 + react-native-reusables (componentes em
  `src/components/ui`), React Query, `@supabase/supabase-js` com AsyncStorage, `node-html-parser` para o HTML
  da nota, Jest (jest-expo; fixtures `.html` via `jest.html-transform.js`), ESLint (eslint-config-expo),
  Prettier. **Roda no Expo Go** (nenhum módulo nativo fora dos incluídos): `npm start`. Build nativo só
  quando entrar Google Sign-In nativo. Tipos do banco gerados: `src/lib/supabase/database.types.ts`
  (`supabase gen types`), aliases em `src/lib/supabase/types.ts`.
- Estrutura do app: `src/features/<domínio>` (`fiscal`, `auth`, `households`, `purchases`, `products`,
  `lists`, `setup`) com `api.ts` (hooks React Query) e lógica pura testada; telas só em `src/app`.
- Design (aprovado com ajustes): visual limpo e moderno, sem referências a folheto de supermercado. Manrope
  como única fonte (`font-sans`, `font-sans-medium`, `font-sans-semibold`, `font-sans-bold`; algarismos
  tabulares), verde `#1E8E3E` como único acento, fundo `#F4F7F3`, texto `#14211A`, alerta `#C8402B`,
  atenção `#C98A1B` só em badges; tema escuro. Preço grande em semibold (`<Price>`) é o único elemento
  ousado. Abas: Início · Histórico · Listas · Conta, com botão central "Escanear nota". **Início = comparação da
  lista ativa entre supermercados** (economia potencial; só mercados com a lista completa disputam o "mais
  barato"; parciais à parte com "Tem X dos N produtos da lista"); tocar no mercado abre `/stores/[id]`.
  **Telas de detalhe (supermercado, produto, compra, lista) seguem um só padrão** (`components/detail-screen.tsx`:
  `DetailScreen` + `HeroHeader`): sem header nativo, botão voltar redondo flutuante (`FloatingBackButton`),
  cabeçalho com "eyebrow" pequeno (Supermercado/Produto/Compra/Lista de compras) e título grande; nada de
  `Stack.Screen headerShown` nas telas internas. Na tela do supermercado o cabeçalho tem apelido grande, razão social + CNPJ, endereço e "N produtos com
  preço · atualizado d mmm aaaa"; admins veem "Editar apelido" (sheet → `rename_store`). Lista de produtos
  = só preços (preço em destaque à direita, "atualizado …" embaixo do nome, "por kg" quando pesado); tocar
  no produto abre um bottom sheet (`components/sheet.tsx`, Modal com SafeAreaProvider próprio) com
  "Adicionar à lista ›" (escolhe a lista; se já estiver nela, soma 1) e "Ver histórico de preços". Botão de
  carrinho flutuante no canto inferior direito com contador; abre painel com fundo escurecido (o botão vira
  um X) com a lista escolhida (chips se houver mais de uma), itens com stepper −/+ (0,5 em KG/L; lixeira no
  mínimo), total neste mercado e "Abrir lista". Nada de seção "lista neste mercado" no topo. Detalhes em `docs/mobile-design-proposal.md`.

## Projeto Supabase (desenvolvimento)

URL `https://qrbshrvumrngyucwnqqj.supabase.co`, ref `qrbshrvumrngyucwnqqj`, publishable key
`sb_publishable_Sn2-5ccICFACIk9uZzS2YA_fs-ucpyU` (embutida em `src/lib/config/env.ts`; é pública). Senha do
banco e service_role nunca no repositório. Regras de domínio acordadas em `docs/business-rules.md`
(catálogo compartilhado; nota importada uma única vez no sistema via fingerprint SHA-256 da chave, que
sobrevive à exclusão; preços sem vínculo com conta/compra; exclusão apaga só dados pessoais).

## Estado atual (07/12/2026)

Concluído e no GitHub:

- Pivô para Supabase: migrações completas e validadas localmente (PostgreSQL 16 embarcado + shim de
  `auth`/`storage`; cenário com convite, importação idempotente, matching entre lojas, estatísticas,
  comparação de lista, sugestões, RLS, imutabilidade de preços, políticas do bucket). ADR-0003,
  `docs/supabase-setup.md`. 9 migrações aplicadas no projeto remoto.
- App: autenticação e-mail/senha (login, cadastro), abas, Início (comparação da lista ativa por supermercado,
  economia potencial, supermercados conhecidos com última compra), Supermercado (lista precificada + montar
  lista), Histórico (gasto do mês, compras e detalhe com itens → produto), Produto (último preço, min/médio/
  máx, confiança, preço por loja), Listas (criar, itens do catálogo ou texto livre, **sugestões de um toque**
  vindas do histórico da família via `suggest_list_products`, marcar, comparar por supermercado com
  cobertura), Conta (nome, família, membros, convite, entrar por código, sair), Scanner (`/scanner`),
  Importação assistida (pré-checagem de nota já cadastrada antes do portal, cartão de verificação sobre a
  WebView, revisão com "Cancelar", tela de sucesso "Compra registrada com sucesso" com "Visualizar
  compra"/"Voltar pro início", tela "Nota já cadastrada" com "Ver compra" / "Enviar nova nota" / "Voltar pro
  início"). Listas podem ser apagadas no fim da tela da lista (confirmação; cascata apaga os itens). **164 testes**, typecheck e lint verdes.
- **Primeira nota real importada pelo Guilherme no celular (06/12, 12 itens, R$ 97,69) com sucesso.** O HTML
  real virou fixture sanitizado e o parser foi ajustado: chave com pontuação fiscal, totais com ponto decimal
  (antes caíam no fallback da soma dos itens, ou seja, a checagem contra o total impresso não acontecia),
  data de emissão em tabela, endereço completo, nome fantasia, detecção do consumidor em tabela. A redação
  **deixava passar o CPF em 11 dígitos sem pontuação** (só pegava o formatado, e ainda marcava um trecho da
  chave como CPF); corrigida (painel "Consumidor" apagado por inteiro + DV de CPF) e o documento já
  armazenado foi substituído pela versão redigida. Dados da loja e da nota corrigidos à mão no banco
  (razão social/nome fantasia/endereço; `issued_at` 09:22:47 com `issued_at_source = DOCUMENT`).
- Correções após testes no aparelho: scanner preto no Expo Go (rota própria `/scanner`); tab bar cortada
  no iPhone; Turnstile preso (`originWhitelist` + frames); **iOS 26: o header nativo é Liquid Glass
  translúcido e o conteúdo fica embaixo dele** → `Screen` usa `contentInsetAdjustmentBehavior="automatic"`
  quando há header (`topInset={false}`); Início não atualizava após importar (faltava invalidar
  `stores`/`lists` no `useImportReceipt`).
- Supermercado da nota real renomeado para "Supermercado Alvorada" (BrasilAPI devolve `nome_fantasia` vazio
  para esse CNPJ, então o enriquecimento não resolveria); o único usuário é admin. Início mostra apelido +
  endereço de cada mercado e a cobertura em texto ("Tem todos os 2 produtos da lista"); a linha de chips
  com os produtos da lista saiu do Início (foco na comparação).
- Histórico tem os gráficos pedidos: "Gastos por mês" (barras dos últimos 6 meses, `components/bar-chart.tsx`
  feito só com Views) e "Por supermercado" (barras de proporção), ambos calculados no app a partir das
  compras carregadas (`features/purchases/spending.ts`, testado). Não dependem do papel admin.
- Toda saída de tela usa `goBackOrHome`/`goHome` (`lib/navigation.ts`): quando não há histórico (deep
  link, reload em desenvolvimento) vai para o Início em vez de disparar "GO_BACK was not handled".
- 08/12: **uma família por pessoa**. O bug "digitei o código e nada mudou" era o `join_household` antigo
  mantendo a família própria quando ela tinha compras, e o app mostrando a primeira associação. Agora
  entrar leva compras/listas junto; a tela Conta mostra membros com papel (Administrador/Membro), convite só
  para o administrador (exige nome da família; sheet pede o nome e gera o código), "Entrar em uma família"
  só quando a pessoa está sozinha, "Sair da família" para membros, "Remover" para o administrador. Dados do
  Guilherme corrigidos à mão: ele é **membro** da família da Juju (ju@gmail.com, administradora), com as 4
  compras movidas; a família antiga foi apagada. Conta de teste criada no emulador: teste1@example.com /
  teste1234 (família "Familia Teste").
- 08/12: compras e listas **pessoais** ("Só minha") escolhidas ao salvar a nota (revisão) e ao criar a lista;
  Histórico com filtro Família | Pessoal (gasto do mês e gráficos seguem o filtro, calculados no app a
  partir de `usePurchases`; `household_summary` deixou de ser usado). **Fotos de produto** (expo-image-picker +
  expo-image-manipulator + expo-image, todos no Expo Go): **só admin** adiciona/troca/remove ("Adicionar
  foto" com câmera/galeria na tela do produto; quem não é admin só vê a foto); miniaturas na tela do
  supermercado. Revisão da nota abre com "Destino da compra" (Da família | Só minha); o gráfico do Histórico
  mostra família e pessoal como barras separadas (a série pessoal só aparece se a pessoa tiver compras pessoais). **Aparência** (Automático/Claro/
  Escuro) em Conta, persistida em AsyncStorage via `features/settings/appearance.tsx`.
- Testes de componente funcionam (`@testing-library/react-native` 14: `render`/`fireEvent` são
  **assíncronos**, sempre `await`); `lucide-react-native` é mockado em `jest.setup.js` (o barrel ESM
  com ~1.600 ícones travava o Jest por minutos).
- Removidos: `apps/api`, `infrastructure/`, `docs/firebase-setup.md`.

Conta de teste (mesma família do Guilherme no celular): gui@gmail.com. Ferramentas remotas que funcionam
sem Docker: `npx supabase@3.5.0 db push --remote --yes`, `db query --remote [--read-only] --file x.sql`,
`storage ls|cp|rm ss:///bucket/... --remote --experimental` (upload só com caminho relativo e sem objeto
existente: `rm` antes de `cp`).

## Pendências que dependem do Guilherme

1. Testar no celular as telas novas: input da lista no iOS 26 (não pode ficar sob o header), sugestões de
   um toque, "Cancelar" na revisão, tela de sucesso após importar, "Nota já cadastrada" ao reler o mesmo QR.
2. Importar notas de outros supermercados para a comparação ter com o que trabalhar.
3. Decidir sobre Google Sign-In (precisa de credenciais OAuth no Google Cloud).

## Plano restante

- Tratar casos do portal (sessão expirada, nota não encontrada, nota cancelada) e confirmar o leiaute com
  notas de outros emitentes de MG (só um supermercado foi visto até agora).
- Enriquecimento de lojas via BrasilAPI no app (`enrich_store`), com allowlist e timeout.
- Importação por XML (parser TS com os mesmos cuidados do Java removido: sem DTD/entidades; verificar
  `cStat` de autorização) e cadastro manual sem preço.
- Início: variações de preço ("subiram/baixaram") a partir de `price_records`.
- Auth: Google via `signInWithOAuth` + deep link; bloqueio por biometria (`expo-local-authentication`).
- Endurecimento: exclusão de conta (LGPD) com função `security definer`, revisão de RLS com `supabase
  test db` quando houver Docker, armazenamento de sessão com SecureStore (LargeSecureStore), CI (GitHub
  Actions: typecheck/lint/test + `supabase db push` em `main`).
- Ícone e splash definitivos; EAS Build quando precisar de módulos nativos.
- Do mockup do Início, ficaram fora do MVP: distância/tempo até o mercado (exige geolocalizar lojas) e aba
  Ofertas.

## Notas desta máquina (Windows, sem virtualização)

- Docker não roda (sem suporte a virtualização), então `supabase start`/`db reset`/`test db` não funcionam;
  migrações são validadas num PostgreSQL 16 embarcado fora do repositório: `~/sc-sqlcheck/run.mjs` +
  `shim.sql` (emula `auth.uid()`, roles `anon`/`authenticated`, `storage.*`), dados em `~/sc-pgdata`, porta
  54331; `node.exe run.mjs all` aplica as migrações e roda os cenários. Tipos: `npx supabase@3 gen types
  typescript --db-url postgresql://postgres@127.0.0.1:54331/postgres --schema public`.
- O Metro (`expo start`) morre de vez em quando com `Error: kill ENOSYS` (bug do CLI no Windows); reiniciar com
  o comando abaixo e reabrir o app. Cuidado ao testar por `adb input tap` no carrinho: os toques removeram
  itens reais da lista do Guilherme (restaurados via SQL).
- Emulador: se o boot a frio ficar sem internet (DNS), iniciar com `emulator -avd Pixel_2 -dns-server
  8.8.8.8,1.1.1.1`. O Expo Go perde a sessão quando o emulador é recriado; logar com a conta de teste.
- Emulador: `adb reverse tcp:8081 tcp:8081`, Metro com `npx expo start --port 8081` (não usar `CI=1`, desliga
  o reload) e abrir `exp://127.0.0.1:8081` no Expo Go; deep link da importação:
  `exp://127.0.0.1:8081/--/import?qr=<url do QR codificada>`. Screenshots: `adb exec-out screencap -p`.
- Build nativo Android falha aqui por caminhos > 260 caracteres (`eas.json` pronto para EAS Build).

## Como rodar

```bash
# Banco (uma vez por projeto Supabase; sem Docker)
npx supabase@3 login && npx supabase@3 link --project-ref <ref> && npx supabase@3 db push

# App (Node 24; Expo Go no celular ou emulador Android)
cd apps/mobile && npm ci && cp .env.example .env     # preencher EXPO_PUBLIC_SUPABASE_URL/ANON_KEY
npm run typecheck && npm run lint && npm test
npm start                                            # "a" abre no emulador; QR abre no Expo Go
```

Documentos: `README.md`, `docs/supabase-setup.md`, `docs/local-development.md`, `docs/nfce-qr-code.md`,
`docs/mobile-design-proposal.md`, `docs/adr/`.
