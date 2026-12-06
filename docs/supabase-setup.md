# Supabase: configuração do projeto

Tudo o que o app precisa do lado do servidor está em `supabase/migrations`. Este guia cria o projeto,
aplica as migrações e configura a autenticação.

## 1. Projeto

Projeto de desenvolvimento já criado:

| Item | Valor |
|---|---|
| Project ref | `qrbshrvumrngyucwnqqj` |
| Project URL | `https://qrbshrvumrngyucwnqqj.supabase.co` |
| Publishable key | `sb_publishable_Sn2-5ccICFACIk9uZzS2YA_fs-ucpyU` (pública por natureza: todas as tabelas têm RLS) |
| Banco (conexão direta) | `db.qrbshrvumrngyucwnqqj.supabase.co:5432`, database `postgres`, user `postgres` |

A **senha do banco** e a chave **service_role** nunca entram no app, no `.env` nem no repositório; use-as
só no CLI, no SQL Editor ou em uma ferramenta de banco. Se a rede não alcançar a porta 5432, use a
connection string do *Session pooler* mostrada em **Connect**, com `sslmode=require`.

Para outro ambiente, crie um projeto em [supabase.com/dashboard](https://supabase.com/dashboard) e copie
URL e publishable key de **Project Settings › API**.

## 2. Aplicar as migrações

Na raiz do repositório (Node 24; o CLI roda via `npx`, sem instalação global, sem Docker):

```bash
npx supabase@3 login                       # abre o navegador e grava um token local
npx supabase@3 link --project-ref qrbshrvumrngyucwnqqj   # pede a senha do banco
npx supabase@3 db push                     # aplica supabase/migrations em ordem
```

Para conferir: **Table Editor** deve listar `profiles`, `households`, `household_members`,
`household_invites`, `stores`, `products`, `product_aliases`, `store_product_codes`, `invoices`,
`invoice_fingerprints`, `invoice_items`, `price_records`, `shopping_lists`, `shopping_list_items`; **Storage** deve mostrar o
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

O projeto de desenvolvimento já está embutido em `src/lib/config/env.ts`: basta `npm start`. Para apontar
para outro projeto, crie `apps/mobile/.env` a partir de `.env.example` com `EXPO_PUBLIC_SUPABASE_URL` e
`EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` e reinicie o servidor (variáveis são lidas no início).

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
- Apagar uma compra remove itens e documento; os registros de preço não têm vínculo com conta, família ou
  compra. Fica apenas o fingerprint (SHA-256) da chave de acesso em `invoice_fingerprints`, para que a nota
  não seja importada de novo por ninguém (`docs/business-rules.md`). Exclusão completa da conta (LGPD)
  entra no endurecimento.
