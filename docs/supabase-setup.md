# Supabase

O Supabase será o backend do Smart Compras: Auth, PostgreSQL e Data API. O mobile usa apenas a chave
publishable e o token da sessão. A senha do banco e a chave `service_role` nunca entram no app.

## 1. Configurar o projeto

No painel do projeto Supabase, abra **Connect** e confirme os dados do banco. Para a conexão direta
fornecida para este projeto, use:

```text
host=db.qrbshrvumrngyucwnqqj.supabase.co
port=5432
database=postgres
user=postgres
```

Use esses dados somente no SQL Editor, DBeaver ou Supabase CLI. Não coloque a senha em
`apps/mobile/.env`, em `EXPO_PUBLIC_*` ou no repositório.

Se a sua rede não alcançar o host direto na porta 5432, use no painel do Supabase a connection string
do **Session pooler**. Nesse caso, substitua `DB_URL`, `DB_USERNAME` e `DB_PASSWORD` pelos valores
fornecidos pelo painel e mantenha `sslmode=require`.

## 2. Criar as tabelas

Os arquivos SQL existentes são a fonte de verdade do schema:

- `apps/api/src/main/resources/db/migration/V1__baseline.sql`: extensões `pg_trgm` e `unaccent`;
- `apps/api/src/main/resources/db/migration/V2__create_business_schema.sql`: tabelas, constraints e índices.

No SQL Editor do Supabase, execute os arquivos na ordem `V1` e depois `V2`:

1. `apps/api/src/main/resources/db/migration/V1__baseline.sql`
2. `apps/api/src/main/resources/db/migration/V2__create_business_schema.sql`

O **Table Editor** deve mostrar as tabelas criadas. A tabela `flyway_schema_history` não é necessária
quando o Supabase é o responsável pelas migrations.

Para validar a conexão sem iniciar o app inteiro, use o SQL Editor do Supabase e consulte:

```sql
select table_name
from information_schema.tables
where table_schema = 'public'
order by table_name;
```

Execute cada versão uma única vez. Para alterações futuras, crie novos arquivos SQL versionados e
aplique-os pelo SQL Editor antes de publicar uma nova versão do app.

## 3. Conectar o mobile

No arquivo `apps/mobile/.env`, configure:

```dotenv
EXPO_PUBLIC_SUPABASE_URL=https://qrbshrvumrngyucwnqqj.supabase.co
EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

O fluxo esperado é:

```text
mobile --Supabase Auth session--> Supabase Auth/Data API --> PostgreSQL
```

O login implementado no app usa e-mail e senha. Ative **Authentication > Providers > Email** no painel
do Supabase. Se **Confirm email** estiver ativo, o cadastro precisa ser confirmado antes do primeiro
login.

## 4. Operação segura

- Nunca exponha `DB_PASSWORD` ou `service_role` no bundle Expo ou em logs.
- A publishable key pode ficar em `EXPO_PUBLIC_*`; ela não concede privilégios administrativos.
- Faça backup/exportação antes de uma migration destrutiva.
- Antes de liberar escrita pelo mobile, habilite RLS e crie policies por usuário. A Data API não deve
  expor tabelas sem autorização de linha.