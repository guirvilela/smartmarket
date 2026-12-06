# Desenvolvimento local

O projeto é um app Expo que fala direto com um projeto Supabase. Nada roda em servidor próprio; não há
Docker, Java ou Maven. Tudo abaixo roda como processo do usuário, sem privilégios de administrador.

## Ferramentas

| Ferramenta | Versão | Observação |
|---|---|---|
| Node | 24 LTS | Recomendado via nvm-windows (`nvm install 24 && nvm use 24`) ou nvm/fnm no Linux/macOS. |
| Git | 2.x | Line endings normalizados por `.gitattributes`. |
| Supabase CLI | 3.x | Via `npx supabase@3 ...`; sem instalação global. `db push`, `link` e `gen types` não precisam de Docker. |
| Expo Go | SDK 58 | App da loja no celular Android, ou instalado automaticamente no emulador por `npm run android`. |
| Android Studio (opcional) | — | Só para o emulador. Um celular na mesma rede Wi-Fi dispensa isso. |

## Preparando uma máquina nova

```bash
git clone https://github.com/guirvilela/smartmarket.git
cd smartmarket/apps/mobile
npm ci
cp .env.example .env            # preencher com URL e anon key do projeto Supabase (docs/supabase-setup.md)
npm run typecheck && npm run lint && npm test
npm start                       # QR Code para abrir no Expo Go; "a" abre no emulador Android
```

O app não usa módulos nativos fora dos incluídos no Expo Go (câmera, WebView, AsyncStorage, SecureStore,
Reanimated, Gesture Handler), então **não é preciso compilar nada** para desenvolver e testar. Um build
nativo (`npm run android:build` ou EAS) só será necessário quando entrar Google Sign-In nativo ou outro
módulo fora do Expo Go.

### Emulador no Windows

O emulador Android usa WHPX e funciona mesmo em máquinas onde o Docker Desktop não roda. Crie um AVD no
Android Studio (API 30+) e rode `npm run android`: o Expo instala o Expo Go no emulador e abre o app.

## Banco (migrações)

As migrações ficam em `supabase/migrations` e são aplicadas ao projeto remoto com `npx supabase@3 db push`
(ver `docs/supabase-setup.md`). Para testar SQL antes de enviar, sem Docker, use um PostgreSQL 16 local:

1. Tenha um PostgreSQL 16 ou 17 (instalação normal, ou binários portáteis) escutando em `127.0.0.1`.
2. Crie os schemas que o Supabase fornece (`auth.users` + `auth.uid()`, `storage.buckets`/`objects` +
   `storage.foldername`, roles `anon`/`authenticated`/`service_role`, schema `extensions`) e aplique os
   arquivos de `supabase/migrations` em ordem. Um shim pronto com esses objetos e um cenário completo
   (convite, importação idempotente, matching, comparação, RLS) foi usado no desenvolvimento; ele não
   está no repositório porque depende de caminhos locais. Peça-o ou recrie a partir da descrição acima.
3. Gere os tipos: `npx supabase@3 gen types typescript --db-url postgresql://postgres@127.0.0.1:5432/postgres --schema public`.

Com Docker disponível, `npx supabase@3 start` sobe o ambiente completo e `npx supabase@3 db reset`
aplica as migrações do zero.

## Validação antes de declarar algo pronto

```bash
cd apps/mobile
npm run typecheck && npm run lint && npm test
npx expo export --platform android --output-dir /tmp/sc-export   # confirma que o bundle fecha
```

## Problemas comuns

- **Tela "O app ainda não está conectado a um projeto Supabase"**: faltam as variáveis no `.env`; depois
  de editar, reinicie `npm start` (variáveis são lidas no início).
- **Expo Go diz que o projeto é de outro SDK**: atualize o Expo Go na loja; ele só roda o SDK mais recente.
- **Celular não encontra o servidor**: mesma rede Wi-Fi e firewall liberando a porta 8081; ou use
  `npx expo start --tunnel`.
- **`permission denied` ao salvar a compra**: a sessão expirou ou as migrações não foram aplicadas; veja
  o código do erro (`HOUSEHOLD_FORBIDDEN`, `UNAUTHENTICATED`) e `docs/supabase-setup.md`.
