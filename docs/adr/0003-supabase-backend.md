# ADR-0003: Backend no Supabase (substitui a API Java)

- Status: aceito
- Data: 2026-12-06
- Substitui: ADR-0001 (seção "API") e ADR-0002 (baseline de segurança da API)

## Contexto

Depois das Tasks 1 e 2, a API em Spring Boot funcionava (132 testes), mas exigia hospedagem própria,
pipeline, banco gerenciado e um segundo ambiente de desenvolvimento (JDK, Maven). Para validar o negócio
primeiro, o custo de manter esse backend não se justifica. O responsável decidiu migrar para o Supabase e
manter apenas o app, falando direto com o banco.

O código removido ficou preservado na tag `java-api-archive` (último commit com `apps/api` e
`infrastructure/`).

## Decisão

Supabase (PostgreSQL gerenciado + Auth + Storage) como único backend. O app Expo usa `@supabase/supabase-js`
com a chave anônima; toda proteção de dados vem de Row Level Security e de funções SQL.

### O que vai para onde

| Preocupação | Antes (Java) | Agora (Supabase) |
|---|---|---|
| Autenticação | Firebase ID token validado pela API | Supabase Auth (e-mail/senha; Google depois). `auth.uid()` nas policies |
| Autorização | Spring Security deny-by-default | RLS em todas as tabelas; `anon` sem privilégios; escrita em catálogo/preços só via funções `security definer` |
| Leitura do QR/HTML | Parsers Java | Parsers TypeScript no app (`src/features/fiscal`), mesmos testes portados |
| Importação da nota | Serviço Java transacional | Função `import_invoice(jsonb)`: valida chave (DV), CNPJ × chave, soma dos itens, idempotência; faz matching e grava preços em uma transação |
| Matching de produtos | Serviço + pg_trgm | Função `private.match_product`: GTIN → código da loja → alias → nome exato → trigram (mesma variante e mesma embalagem) → cria |
| Documento fiscal | Coluna criptografada AES-256-GCM | Bucket privado `fiscal-documents` (criptografia em repouso do Storage), caminho `<família>/<chave>.html`, policies por família; CPF/nome/e-mail removidos pelo app antes do upload |
| Dados externos (BrasilAPI) | Cliente HTTP na API com allowlist | O app consulta `brasilapi.com.br` e envia só campos permitidos para `enrich_store`; QSA nunca é gravado |
| Rate limit | Bucket4j | Limites do Supabase Auth e do PostgREST; revisitar no endurecimento |
| Documentação da API | OpenAPI | Tipos gerados (`supabase gen types`) em `src/lib/supabase/database.types.ts` |

### Modelo

`profiles`, `households` (famílias), `household_members`, `household_invites`; `stores`; `products`,
`product_aliases`, `store_product_codes`; `invoices`, `invoice_items`, `price_records` (append-only, sem dados
pessoais e sem referência à compra que os originou, legível por todos os usuários autenticados para a
comparação entre mercados);
`invoice_fingerprints` (SHA-256 da chave, sem dono: mantém a regra "uma nota só entra uma vez" mesmo após a
exclusão do histórico; ver `docs/business-rules.md`); `shopping_lists`, `shopping_list_items`. Funções públicas: `import_invoice`, `product_stats`,
`household_summary`, `compare_shopping_list`, `create_household_invite`, `join_household`, `enrich_store`.
View `product_latest_store_prices`. Helpers em schema `private` (não exposto pela API).

Erros das funções saem com mensagem em pt-BR e um código estável em `hint`
(`INVOICE_ALREADY_IMPORTED`, `INVOICE_TOTAL_MISMATCH`, `HOUSEHOLD_FORBIDDEN`...), que o app mostra e usa.

### Famílias: vínculo por convite, não por CPF

Cada conta nasce com uma família própria; para juntar pessoas, um membro gera um código de 8 caracteres
(válido por 7 dias, uso único) e a outra pessoa informa o código. Vincular por CPF + nome foi considerado e
rejeitado: não existe fonte pública e legal que devolva dados de uma pessoa a partir do CPF (a Receita só
oferece consulta de situação cadastral com captcha; serviços que "descobrem" dados por CPF operam fora da
LGPD), CPF é dado pessoal sensível ao vazamento, e um vínculo baseado em dados conhecidos por terceiros
permitiria que qualquer pessoa com o CPF de alguém entrasse na família dela. O CPF impresso em algumas
notas ("CPF na nota") é removido do documento antes do armazenamento.

### Desenvolvimento sem Docker

O CLI do Supabase precisa de Docker para o ambiente local completo (`supabase start`), indisponível na
estação atual. As migrações são validadas contra um PostgreSQL 16 local (binários embarcados) com um shim
dos schemas `auth` e `storage`, e aplicadas ao projeto remoto com `supabase db push`, que não exige Docker.
Os tipos TypeScript são gerados do banco local com `supabase gen types --db-url`.

## Consequências

- Um único código-base (app) e um único serviço gerenciado; sem Java, Maven, Docker ou Jenkins no repositório.
- Lógica de negócio sensível (validação da nota, matching, preços) vive em SQL dentro do banco, onde o
  cliente não consegue contorná-la; a lógica de leitura de documentos vive no app e pode ser movida para
  uma Edge Function se precisar ficar privada.
- O app roda no Expo Go (nenhum módulo nativo fora dos incluídos), o que dispensa o build nativo para
  validar o produto. Google Sign-In nativo exigirá dev client depois; até lá, o fluxo OAuth via navegador
  funciona no Expo Go.
- Os requisitos de segurança do plano permanecem, com implementação adaptada (tabela acima). Criptografia
  de coluna própria para o documento fiscal fica como opção futura (pgsodium/Vault) se a criptografia em
  repouso do Storage for considerada insuficiente.
