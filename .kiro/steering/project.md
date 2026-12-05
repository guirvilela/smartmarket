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
- Código, pacotes, nomes de arquivo e commits em inglês. Textos exibidos ao usuário e `detail` dos erros da
  API em pt-BR. Documentação em `docs/` em pt-BR.
- Antes de usar uma API do Expo/Spring, confirmar a versão instalada (Boot 4 e Expo 58 mudaram muito;
  verificar nos jars/node_modules ou nos docs versionados, nunca de memória).
- Validar com testes antes de declarar algo pronto: `./mvnw verify` (API) e `npm run typecheck && npm run
  lint && npm test` (mobile).

## O produto

App mobile (Android primeiro) para registrar compras de supermercado lendo o QR Code da NFC-e, manter
histórico de preços por produto e comparar listas de compras entre supermercados. Fase 1 / MVP do documento
"Compras Inteligentes".

Escopo do MVP: auth Firebase (e-mail/senha + Google; biometria como bloqueio do app); leitura de QR Code
NFC-e; supermercados por CNPJ (BrasilAPI; nunca armazenar sócios/QSA); produtos com matching determinístico
(GTIN → código da loja → alias → trigram pg_trgm com mesma embalagem; variantes ZERO/DIET/INTEGRAL etc.
nunca se misturam; 1L ≠ 2L); histórico de preços (nunca sobrescrever; preço unitário derivado = total/qtd
marcado DERIVED; normalização por KG/L/UN); histórico de compras; cadastro manual sem preço; listas e
comparação por supermercado informando cobertura (itens faltantes nunca viram "mais barato").

Segurança (requisitos, não opcionais): deny-by-default; consultas parametrizadas; allowlist de hosts para
qualquer chamada externa e para a WebView; rate limit; documentos fiscais criptografados AES-256-GCM e
separados dos preços; LGPD (export/delete); nenhum dado pessoal em logs (token, e-mail, CPF, chave de
acesso, corpo de requisição).

### Como a NFC-e é lida (PoC validada em MG)

QR real: `https://portalsped.fazenda.mg.gov.br/portalnfce/sistema/qrcode.xhtml?p=31261221414958002061650050005379711951134300%7C3%7C1`
(leiaute v3: `chave|3|tpAmb`, sem hash). O portal de MG exige Cloudflare Turnstile + botão "Visualizar"
(POST JSF) antes de mostrar a nota, então **a API não consulta o portal**. Estratégia principal: WebView
assistida no app (o usuário resolve o Turnstile, o app captura o HTML e envia à API). Alternativas: XML da
nota e chave digitada (cadastro sem preço). **Nunca contornar CAPTCHA.** O app só navega em hosts do
`UfPortalRegistry`.

HTML da nota de MG: itens em `<tbody id="myTable">` com `<h7>DESCRIÇÃO</h7>` e `(Código: N)`, `Qtde total
de ítens: 1.8880`, `UN: KG`, `Valor total R$: R$ 33,95` (sem preço unitário, GTIN ou desconto); totais em
`<strong>Valor total R$</strong>` → 196.02; chave formatada no accordion; emitente MAGLIONI RIBEIRO & CIA
LTDA (PRINCESA), CNPJ 21414958002061, Varginha-MG; 12 itens somando R$ 196,02. O HTML completo será
fornecido pelo Guilherme como fixture de teste (ainda pendente).

## Stack e decisões (detalhes em docs/adr)

- Monorepo: `apps/api`, `apps/mobile`, `docs/`, `infrastructure/`. Sem workspace npm na raiz.
- API: Java 21, **Spring Boot 4.2.0** (não 3.x: a linha 3.5 saiu do suporte OSS em 06/2026), Maven via
  wrapper, PostgreSQL 16, Flyway (`ddl-auto=validate`), JPA, Spring Security OAuth2 Resource Server validando
  ID tokens do Firebase (issuer `https://securetoken.google.com/<project-id>`, audience = project id,
  claims `sub`, `iat`, `auth_time`), springdoc (só perfil `dev`), WireMock, ArchUnit. Sem Lombok. Sem Docker
  nos testes: PostgreSQL embarcado (`io.zonky.test:embedded-postgres`), também usado pelo runner local.
- Mobile: **Expo SDK 58** (React Native 0.88, nova arquitetura), TypeScript estrito, Expo Router em
  `src/app`, NativeWind v4 + react-native-reusables (componentes copiados em `src/components/ui`), Reanimated
  4 (a versão do SDK; o plano citava 3), React Query, Jest (jest-expo), ESLint (eslint-config-expo), Prettier.
  Build nativo via prebuild + dev client (`npm run android`), nunca editar `android/` à mão.
- Infra: `infrastructure/docker-compose.yml` (Postgres + API), `infrastructure/api/Dockerfile` (multi-stage,
  non-root, read-only), `infrastructure/Jenkinsfile` (estágios paralelos api/mobile). AWS/Redis/RabbitMQ só
  com necessidade real.
- Estrutura da API: monólito modular `br.com.smartcompras.api.<módulo>` (`shared`, `identity`, `fiscal`;
  próximos: `stores`, `catalog`, `invoices`, `pricing`, `lists`). Controllers em `<módulo>.web`. ArchUnit
  proíbe ciclos entre módulos e dependência de `shared` em módulos de negócio. Erros: lançar
  `ApiException`/`InvalidInputException` (em `shared.error`) com `code` estável e `detail` pt-BR; viram
  problem+json com `requestId`.
- Design do app (aprovado com ajustes): visual limpo e moderno, sem referências a folheto de supermercado.
  Manrope como única fonte (400/500/600/700, algarismos tabulares), verde `#1E8E3E` como único acento,
  fundo `#F4F7F3`, texto `#14211A`, alerta `#C8402B` (preço subiu/erro), atenção `#C98A1B` só em badges;
  tema escuro com mesmos tons. Preço grande em semibold é o único elemento ousado. Abas: Início · Compras ·
  Listas · Conta, com botão "Escanear nota" central. Detalhes em `docs/mobile-design-proposal.md`.

## Estado atual (05/12/2026)

Concluído e no GitHub:

- **Task 1** (bootstrap + API com segurança e testes base): commits `322a8f3`, `aa8b866`.
- **Task 2** (módulo fiscal): `AccessKey` (DV módulo 11), `NfceQrCodeParser` (leiautes 2.00 e 3.00, online
  e contingência), `UfPortalRegistry` (27 UFs, allowlist de hosts, `ImportMethod` por UF: WebView assistida só
  em MG), `POST /api/v1/fiscal/qr-codes/inspect`. Commit `daeee58`. Doc: `docs/nfce-qr-code.md`.
- **Task 9 (parcial)**: app Expo criado com tooling, tokens, fontes, cliente da API tipado (bearer,
  `X-Request-Id`, problem+json → `ApiError` com mensagens pt-BR), React Query, tela de conexão que chama
  `/actuator/health` e `/api/v1/me`. Commits `45a212f`, `ee2eb47`. Falta: design system completo e telas.
- **Task 10 (parcial)**: `docs/firebase-setup.md`; `app.config.ts` ativa plugins do Firebase só quando
  `apps/mobile/google-services.json` existir; `src/features/auth/auth-session.tsx` é o seam (hoje "sem
  sessão"). Falta tudo que depende do projeto Firebase.
- Testes: API 132 verdes (`./mvnw verify`, ~1 min); mobile 15 verdes.

Não concluído nesta máquina: build do dev client Android. Falha por caminhos > 260 caracteres gerados pelo
CMake para o codegen do Reanimated/Gesture Handler (`Filename longer than 260 characters`); requer
"caminhos longos" habilitados no Windows (admin) ou build em Linux/macOS ou EAS Build (`eas.json` pronto).
Não adianta `subst` nem mover o repositório (testado).

## Pendências que dependem do Guilherme

1. HTML completo da nota de MG (fixture para a Task 3).
2. Projeto Firebase: `google-services.json` em `apps/mobile/` e Web client ID do Google (Task 10).
3. Máquina com build Android funcional (ver acima) para validar o app no dispositivo.

## Plano restante

3. Fiscal: parser HTML de MG (jsoup) + parser XML (XXE desligado) + redação de PII + validador de
   consistência (soma dos itens = total), ADR-0003.
4. Stores: supermercado por CNPJ via BrasilAPI (allowlist de host, timeout, cache; nunca persistir QSA).
5. Catalog + matching determinístico (GTIN → código da loja → alias → trigram com mesma embalagem; variantes
   e volumes nunca se misturam).
6. Invoices + pricing ponta a ponta (importação idempotente por chave, documento criptografado AES-256-GCM
   separado dos preços, histórico append-only, preço unitário DERIVED, normalização KG/L/UN).
7. Identity completa, autorização por dono, rate limit (Bucket4j), auditoria, LGPD export/delete,
   OWASP dependency-check no build.
8. Consultas: estatísticas (janela 90 dias, confiança LOW/MEDIUM/HIGH), listas, comparação por supermercado
   com cobertura, `openapi.json` versionado.
9. App: design system completo conforme a direção aprovada + spike da WebView com Turnstile (allowlist).
10. Auth no app (Firebase e-mail/senha + Google, biometria como bloqueio) quando os arquivos chegarem.
11. Scanner (expo-camera) + fluxo de importação (QR → inspect → WebView → HTML → API).
12. Home, histórico de compras, detalhe do produto.
13. Listas e comparação.
14. Endurecimento, CI/CD, aceite.

## Como rodar

```bash
# API (JDK 21 no JAVA_HOME; Maven vem pelo wrapper; PostgreSQL embarcado, sem Docker)
cd apps/api && ./mvnw verify
FIREBASE_PROJECT_ID=<id> ./mvnw spring-boot:test-run   # http://localhost:8080, Swagger no perfil dev

# Mobile (Node 24; Android SDK + emulador ou celular)
cd apps/mobile && npm ci && cp .env.example .env
npm run typecheck && npm run lint && npm test
npm run android                                       # prebuild + dev client
```

Documentos: `README.md`, `docs/local-development.md`, `docs/firebase-setup.md`, `docs/nfce-qr-code.md`,
`docs/mobile-design-proposal.md`, `docs/adr/`, `infrastructure/README.md`.
