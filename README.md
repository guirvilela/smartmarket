# Smart Compras

Aplicativo para registrar compras de supermercado a partir do QR Code da NFC-e, acompanhar o histórico de
preços por produto e comparar listas de compras entre supermercados. Fase 1 (MVP) do documento
"Compras Inteligentes".

## Estrutura

```
apps/mobile/       App Expo SDK 58 / React Native (Expo Router, NativeWind, Supabase)
supabase/          Migrações SQL (tabelas, RLS, funções, bucket) e configuração do CLI
docs/              Documentação, ADRs e direção visual
```

A API Java e a infraestrutura Docker/Jenkins das primeiras tasks foram substituídas pelo Supabase
(ADR-0003). O estado anterior está na tag `java-api-archive`.

## Começando

Pré-requisitos: Node 24 (LTS), Git, um projeto Supabase e o Expo Go no celular (ou um emulador Android).
Detalhes em [docs/supabase-setup.md](docs/supabase-setup.md) e [docs/local-development.md](docs/local-development.md).

```bash
npx supabase@3 login && npx supabase@3 link --project-ref <ref> && npx supabase@3 db push

cd apps/mobile
npm ci && cp .env.example .env            # URL e anon key do projeto
npm run typecheck && npm run lint && npm test
npm start                                 # abre no Expo Go
```

## Documentação

- [Configuração do Supabase](docs/supabase-setup.md)
- [Desenvolvimento local](docs/local-development.md)
- [QR Code da NFC-e](docs/nfce-qr-code.md)
- [Direção visual do app](docs/mobile-design-proposal.md)
- ADRs: [0001 monorepo e stack](docs/adr/0001-monorepo-and-stack.md) ·
  [0002 segurança da API (substituído)](docs/adr/0002-api-security-baseline.md) ·
  [0003 backend no Supabase](docs/adr/0003-supabase-backend.md)
