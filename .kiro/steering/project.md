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
`RECEIPT_CAPTURE_SCRIPT` (`src/features/purchases/receipt-capture.ts`) esconde o cromo do portal e deixa
visíveis só o widget do Turnstile e o botão; quando o portal emite `cf-turnstile-response`, o script toca em
"Visualizar" sozinho (**nunca contornar CAPTCHA**: o widget continua sendo resolvido pelo Cloudflare/pessoa);
instruções para interação manual só após `CHALLENGE_PATIENCE_MS` (8 s); botão "Mostrar o portal completo"
(`FULL_PAGE_SCRIPT`) desfaz o recorte. Navegação do frame principal restrita a `isAllowedNavigation`
(hosts da UF + `challenges.cloudflare.com`); `originWhitelist` da WebView = `WEBVIEW_ORIGIN_WHITELIST`
(inclui `about:*`, `blob:*`, `data:*` porque o Turnstile cria frames `about:srcdoc`/`blob:` e sem isso fica
preso em "Verifying…"; esses esquemas só valem em sub-frames). Quando `#myTable` aparece o script envia o
HTML → `parseMgReceiptHtml` → tela de revisão → upload do HTML redigido para
`fiscal-documents/<família>/<chave>.html` → RPC `import_invoice` → detalhe da compra.

HTML da nota de MG: itens em `<tbody id="myTable">` com `<h7>DESCRIÇÃO</h7>` e `(Código: N)`, `Qtde total
de ítens: 1.8880`, `UN: KG`, `Valor total R$: R$ 33,95` (sem preço unitário, GTIN ou desconto); totais em
`<strong>Valor total R$</strong>` → 196.02; chave formatada no accordion; emitente MAGLIONI RIBEIRO & CIA
LTDA (PRINCESA), CNPJ 21414958002061, Varginha-MG; 12 itens somando R$ 196,02. O parser foi escrito contra
um **fixture sintético** com essa estrutura (`src/features/fiscal/__fixtures__/mg-synthetic-receipt.html`);
quando o HTML real chegar, substituir o fixture e ajustar seletores.

## Stack e decisões (detalhes em docs/adr)

- Monorepo: `apps/mobile`, `supabase/`, `docs/`. **Sem backend próprio**: a API Java e `infrastructure/`
  foram removidas no pivô para Supabase (ADR-0003); o estado anterior está na tag `java-api-archive`.
- Backend: Supabase (PostgreSQL 17 gerenciado, Auth, Storage). Migrações em `supabase/migrations`
  (7 arquivos: extensões e helpers no schema `private`; identidade e famílias; lojas e catálogo; compras e
  preços; listas; bucket; view de preços por loja com nome/embalagem do produto + `household_stores`).
  Funções públicas: `import_invoice(jsonb)`, `product_stats`, `household_summary`, `household_stores`,
  `compare_shopping_list`, `create_household_invite`, `join_household`, `enrich_store`. View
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
  barato"; parciais à parte com "faltam N"); tocar no mercado abre `/stores/[id]` com a lista precificada
  ali e busca para montar a lista na mesma tela. Detalhes em `docs/mobile-design-proposal.md`.

## Projeto Supabase (desenvolvimento)

URL `https://qrbshrvumrngyucwnqqj.supabase.co`, ref `qrbshrvumrngyucwnqqj`, publishable key
`sb_publishable_Sn2-5ccICFACIk9uZzS2YA_fs-ucpyU` (embutida em `src/lib/config/env.ts`; é pública). Senha do
banco e service_role nunca no repositório. Regras de domínio acordadas em `docs/business-rules.md`
(catálogo compartilhado; nota importada uma única vez no sistema via fingerprint SHA-256 da chave, que
sobrevive à exclusão; preços sem vínculo com conta/compra; exclusão apaga só dados pessoais).

## Estado atual (06/12/2026)

Concluído e no GitHub:

- Pivô para Supabase: migrações completas e validadas localmente (PostgreSQL 16 embarcado + shim de
  `auth`/`storage`; cenário com convite, importação idempotente, matching entre lojas, estatísticas,
  comparação de lista, RLS, imutabilidade de preços, políticas do bucket). ADR-0003, `docs/supabase-setup.md`.
- App: autenticação e-mail/senha (login, cadastro), abas, Início (comparação da lista ativa por supermercado,
  economia potencial, lista de supermercados conhecidos), Supermercado (lista precificada + montar lista),
  Histórico (gasto do mês, compras e detalhe com itens → produto), Produto (último preço, min/médio/máx,
  confiança, preço por loja), Listas (criar, itens do catálogo ou texto livre, marcar, comparar por
  supermercado com cobertura), Conta (nome, família, membros, convite, entrar por código, sair), Scanner
  (`/scanner`), Importação assistida (cartão de verificação sobre a WebView, allowlist, revisão, salvar).
  Módulo fiscal portado para TypeScript; **146 testes**, typecheck e lint verdes; `expo export` fecha o
  bundle. Último commit: `a0baf8c`.
- Correções após teste no aparelho/emulador: scanner ficava preto no Expo Go (conflito entre a aba `scan` e
  a rota do scanner → rota própria `/scanner`); rótulos da tab bar cortados no iPhone (altura
  `58 + insets.bottom`); Turnstile preso em "Verifying…" (`originWhitelist` bloqueava os frames internos do
  widget → `WEBVIEW_ORIGIN_WHITELIST` + `isAllowedNavigation(..., isTopFrame)`); portal escondido atrás do
  cartão "Confirme que é você" com auto-"Visualizar" após o token.
- Removidos: `apps/api`, `infrastructure/`, `docs/firebase-setup.md`.

Migrações aplicadas ao projeto remoto (`supabase db push --remote`; o CLI 3.x exige `--remote`) e auth
configurado via `supabase config push` (config.jsonc podado para declarar só: redirect URLs, confirmação de
e-mail desligada, senha mínima 8). Testado no emulador com Expo Go contra o projeto real: cadastro cria
perfil + família (trigger), Início, criação de lista e item (RLS), scanner lê QR pela câmera virtual, portal
da SEFAZ-MG abre dentro do cartão com widget + botão visíveis. O Turnstile não conclui no emulador Pixel_2
API 30 (WebView Chrome 83 de 2020); AVD `Pixel_7_API35` foi criado (system image android-35) mas o boot não
foi verificado. Num celular atual o widget deve passar e o app toca em "Visualizar". Conta de teste:
gui@gmail.com. O parser HTML **ainda não viu uma nota real**.

## Pendências que dependem do Guilherme

1. (feito) Migrações e config aplicadas ao projeto. Para novas migrações: `npx supabase@3 db push --remote`.
2. Testar a importação no celular (Expo Go) com a nota de hoje: QR → cartão de verificação → revisão →
   salvar. Se o Turnstile travar também no celular, reportar o que aparece no cartão; se o parser falhar no
   HTML real, usar "Mostrar o portal completo", capturar o erro/HTML e ajustar `parseMgReceiptHtml` e os
   seletores do `restyle()` em `receipt-capture.ts` (`#myTable`, botão "Visualizar", `.cf-turnstile`).
3. Decidir sobre Google Sign-In (precisa de credenciais OAuth no Google Cloud).

## Plano restante

- Validar ponta a ponta no Expo Go com o projeto real; ajustar o parser com o HTML real; tratar casos do
  portal (sessão expirada, nota não encontrada, nota cancelada).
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
