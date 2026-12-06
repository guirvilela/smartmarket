# Supabase: configuração do projeto

Tudo o que o app precisa do lado do servidor está em `supabase/migrations`. Este guia cria o projeto,
aplica as migrações e configura a autenticação.

## 1. Criar o projeto

1. Em [supabase.com/dashboard](https://supabase.com/dashboard), crie um projeto (ex.: `smart-compras`),
   região `South America (São Paulo)`. Guarde a **senha do banco**: ela é pedida ao vincular o CLI.
2. Em **Project Settings › API** copie:
   - **Project URL** (`https://<ref>.supabase.co`);
   - **anon / publishable key** (pública por natureza: todas as tabelas têm RLS).
3. O **project ref** é o trecho `<ref>` da URL (também em Project Settings › General).

## 2. Aplicar as migrações

Na raiz do repositório (Node 24; o CLI roda via `npx`, sem instalação global, sem Docker):

```bash
npx supabase@3 login                       # abre o navegador e grava um token local
npx supabase@3 link --project-ref <ref>    # pede a senha do banco
npx supabase@3 db push                     # aplica supabase/migrations em ordem
```

Para conferir: **Table Editor** deve listar `profiles`, `households`, `household_members`,
`household_invites`, `stores`, `products`, `product_aliases`, `store_product_codes`, `invoices`,
`invoice_items`, `price_records`, `shopping_lists`, `shopping_list_items`; **Storage** deve mostrar o
bucket privado `fiscal-documents`; **Database › Functions** deve listar `import_invoice`,
`product_stats`, `household_summary`, `compare_shopping_list`, `create_household_invite`,
`join_household`, `enrich_store`.

Alternativa sem CLI: abra **SQL Editor** e execute os arquivos de `supabase/migrations` um a um, em ordem
de nome. Nesse caso o histórico de migrações do CLI não é preenchido; fique em um método só.

## 3. Autenticação

Em **Authentication › Providers › Email**:

- **Enable email provider**: ligado.
- **Confirm email**: para testar rápido, desligue (a conta entra direto). Com confirmação ligada, o
  link do e-mail precisa abrir o app (deep link `smartcompras://`); isso entra junto com o Google.
- **Minimum password length**: 8.

Em **Authentication › URL Configuration**, adicione aos *Redirect URLs*: `smartcompras://**` e, para o
Expo Go, `exp://**`.

### Google (depois)

1. No Google Cloud Console crie credenciais OAuth: um **Web client** (Supabase precisa de client ID e
   secret) e, para login nativo futuro, um **Android client** com o SHA-1 do keystore.
2. Em **Authentication › Providers › Google** cole client ID e secret e ligue o provedor.
3. No app, `supabase.auth.signInWithOAuth({ provider: 'google' })` abre o navegador do sistema
   (`expo-web-browser`) e volta pelo deep link. Funciona no Expo Go; o botão entra quando o provedor
   estiver configurado.

## 4. Configurar o app

```bash
cd apps/mobile
cp .env.example .env
# EXPO_PUBLIC_SUPABASE_URL=https://<ref>.supabase.co
# EXPO_PUBLIC_SUPABASE_ANON_KEY=<anon key>
npm start                     # Expo Go no celular (mesma rede) ou emulador
```

Sem o `.env`, o app abre uma tela explicando o que falta.

## 5. Primeiro uso

1. Criar conta (nome, e-mail, senha). A família "Minha família" é criada automaticamente.
2. Botão central **Escanear nota** › ler o QR Code do cupom (MG) › resolver a verificação da SEFAZ no
   próprio app › "Visualizar" › conferir itens › **Salvar compra**.
3. Em **Conta**, gerar um código de convite e passá-lo a quem mora com você.

## 6. Manutenção

- Nova migração: crie `supabase/migrations/<AAAAMMDDHHMMSS>_<nome>.sql` e rode `npx supabase@3 db push`.
- Tipos TypeScript: `npx supabase@3 gen types typescript --linked --schema public > apps/mobile/src/lib/supabase/database.types.ts`
  (ou `--db-url` apontando para um PostgreSQL local com as migrações aplicadas), depois `npx prettier --write`.
- Validação local das migrações sem Docker: `docs/local-development.md`, seção "Banco".

## Dados pessoais

- `profiles` guarda apenas nome de exibição; e-mail fica em `auth.users`.
- Documentos fiscais são salvos sem CPF, nome e e-mail do consumidor (removidos pelo app).
- Apagar uma compra remove itens e documento; os registros de preço ficam anônimos (sem vínculo com a
  família). Exclusão completa da conta (LGPD) entra no endurecimento.
