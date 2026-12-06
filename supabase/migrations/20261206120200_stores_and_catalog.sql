-- Stores (supermarkets, keyed by CNPJ) and the shared product catalog. Both are readable by every
-- signed-in user and written only through functions, so prices collected by one family help all.
-- Store data is limited to what the receipt and BrasilAPI expose about the company itself; partner
-- (QSA) information is never stored.

create table public.stores (
  id uuid primary key default gen_random_uuid(),
  cnpj text not null unique check (cnpj ~ '^[0-9]{14}$'),
  legal_name text not null check (char_length(legal_name) between 1 and 200),
  trade_name text check (char_length(trade_name) between 1 and 200),
  street text,
  number text,
  neighborhood text,
  city text,
  uf text check (uf ~ '^[A-Z]{2}$'),
  postal_code text check (postal_code ~ '^[0-9]{8}$'),
  source text not null check (source in ('INVOICE', 'BRASILAPI', 'MANUAL')),
  enriched_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.products (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 200),
  normalized_name text not null,
  gtin text unique check (gtin ~ '^[0-9]{8,14}$'),
  variant text,
  package_quantity numeric(12, 4) check (package_quantity > 0),
  package_unit text check (package_unit in ('KG', 'G', 'L', 'ML', 'UN')),
  base_unit text check (base_unit in ('KG', 'L', 'UN')),
  base_quantity numeric(14, 6) check (base_quantity > 0),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index products_normalized_name_trgm_idx on public.products using gin (normalized_name extensions.gin_trgm_ops);
create index products_normalized_name_idx on public.products (normalized_name);

-- Alternative spellings seen on receipts, each pointing to exactly one product.
create table public.product_aliases (
  normalized_alias text primary key,
  product_id uuid not null references public.products (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);
create index product_aliases_product_idx on public.product_aliases (product_id);

-- Internal item code a store prints on its receipts.
create table public.store_product_codes (
  store_id uuid not null references public.stores (id) on delete cascade,
  code text not null check (char_length(code) between 1 and 60),
  product_id uuid not null references public.products (id) on delete cascade,
  last_description text,
  updated_at timestamptz not null default now(),
  primary key (store_id, code)
);
create index store_product_codes_product_idx on public.store_product_codes (product_id);

create trigger stores_set_updated_at before update on public.stores
  for each row execute function private.set_updated_at();
create trigger products_set_updated_at before update on public.products
  for each row execute function private.set_updated_at();

-- Inserts the store seen on a receipt or fills in blanks of an existing one. Never downgrades data
-- already enriched from BrasilAPI.
create or replace function private.upsert_store(p_store jsonb)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cnpj text := regexp_replace(coalesce(p_store ->> 'cnpj', ''), '[^0-9]', '', 'g');
  v_id uuid;
begin
  if v_cnpj !~ '^[0-9]{14}$' then
    raise exception 'O CNPJ do estabelecimento é inválido.' using hint = 'STORE_CNPJ_INVALID';
  end if;

  insert into public.stores (cnpj, legal_name, trade_name, street, number, neighborhood, city, uf, postal_code, source)
  values (
    v_cnpj,
    left(coalesce(nullif(btrim(p_store ->> 'legal_name'), ''), 'Estabelecimento ' || v_cnpj), 200),
    left(nullif(btrim(p_store ->> 'trade_name'), ''), 200),
    left(nullif(btrim(p_store ->> 'street'), ''), 200),
    left(nullif(btrim(p_store ->> 'number'), ''), 20),
    left(nullif(btrim(p_store ->> 'neighborhood'), ''), 100),
    left(nullif(btrim(p_store ->> 'city'), ''), 100),
    nullif(upper(btrim(p_store ->> 'uf')), ''),
    nullif(regexp_replace(coalesce(p_store ->> 'postal_code', ''), '[^0-9]', '', 'g'), ''),
    'INVOICE'
  )
  on conflict (cnpj) do update set
    trade_name = coalesce(public.stores.trade_name, excluded.trade_name),
    street = coalesce(public.stores.street, excluded.street),
    number = coalesce(public.stores.number, excluded.number),
    neighborhood = coalesce(public.stores.neighborhood, excluded.neighborhood),
    city = coalesce(public.stores.city, excluded.city),
    uf = coalesce(public.stores.uf, excluded.uf),
    postal_code = coalesce(public.stores.postal_code, excluded.postal_code)
  returning id into v_id;

  return v_id;
end;
$$;

-- Applies company data fetched by the app from BrasilAPI (https://brasilapi.com.br/api/cnpj/v1/<cnpj>).
-- Only the listed keys are read; anything else in the payload (including "qsa") is ignored.
create or replace function public.enrich_store(p_cnpj text, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cnpj text := regexp_replace(coalesce(p_cnpj, ''), '[^0-9]', '', 'g');
begin
  if auth.uid() is null then
    raise exception 'Autenticação necessária.' using errcode = '42501', hint = 'UNAUTHENTICATED';
  end if;
  if v_cnpj !~ '^[0-9]{14}$' then
    raise exception 'O CNPJ do estabelecimento é inválido.' using hint = 'STORE_CNPJ_INVALID';
  end if;

  update public.stores s set
    legal_name = coalesce(left(nullif(btrim(p_data ->> 'razao_social'), ''), 200), s.legal_name),
    trade_name = coalesce(left(nullif(btrim(p_data ->> 'nome_fantasia'), ''), 200), s.trade_name),
    street = coalesce(left(nullif(btrim(concat_ws(' ', p_data ->> 'descricao_tipo_de_logradouro', p_data ->> 'logradouro')), ''), 200), s.street),
    number = coalesce(left(nullif(btrim(p_data ->> 'numero'), ''), 20), s.number),
    neighborhood = coalesce(left(nullif(btrim(p_data ->> 'bairro'), ''), 100), s.neighborhood),
    city = coalesce(left(nullif(btrim(p_data ->> 'municipio'), ''), 100), s.city),
    uf = coalesce(nullif(upper(btrim(p_data ->> 'uf')), ''), s.uf),
    postal_code = coalesce(nullif(regexp_replace(coalesce(p_data ->> 'cep', ''), '[^0-9]', '', 'g'), ''), s.postal_code),
    source = 'BRASILAPI',
    enriched_at = now()
  where s.cnpj = v_cnpj;

  if not found then
    raise exception 'Estabelecimento não encontrado.' using hint = 'STORE_NOT_FOUND';
  end if;
end;
$$;

-- Deterministic matching, in order: GTIN, store item code, known alias, exact normalized name,
-- trigram similarity restricted to the same variant and the same package. Anything else becomes a new
-- product. Returns the product and how it was found.
create or replace function private.match_product(
  p_store_id uuid,
  p_store_code text,
  p_gtin text,
  p_description text,
  p_user_id uuid
)
returns table (product_id uuid, method text, confidence numeric)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_normalized text := private.normalize_text(p_description);
  v_parsed record;
  v_id uuid;
  v_similarity numeric;
begin
  if v_normalized is null then
    raise exception 'A descrição do item está vazia.' using hint = 'ITEM_DESCRIPTION_EMPTY';
  end if;

  if p_gtin is not null then
    select p.id into v_id from public.products p where p.gtin = p_gtin;
    if found then
      return query select v_id, 'GTIN'::text, 1.0::numeric;
      return;
    end if;
  end if;

  if p_store_code is not null then
    select c.product_id into v_id
    from public.store_product_codes c
    where c.store_id = p_store_id and c.code = p_store_code;
    if found then
      return query select v_id, 'STORE_CODE'::text, 1.0::numeric;
      return;
    end if;
  end if;

  select a.product_id into v_id from public.product_aliases a where a.normalized_alias = v_normalized;
  if found then
    return query select v_id, 'ALIAS'::text, 1.0::numeric;
    return;
  end if;

  select p.id into v_id from public.products p where p.normalized_name = v_normalized order by p.created_at limit 1;
  if found then
    return query select v_id, 'EXACT_NAME'::text, 1.0::numeric;
    return;
  end if;

  select * into v_parsed from private.parse_description(p_description);

  select p.id, extensions.similarity(p.normalized_name, v_normalized)
  into v_id, v_similarity
  from public.products p
  where p.normalized_name operator(extensions.%) v_normalized
    and p.variant is not distinct from v_parsed.variant
    and p.package_unit is not distinct from v_parsed.package_unit
    and p.package_quantity is not distinct from v_parsed.package_quantity
    and extensions.similarity(p.normalized_name, v_normalized) >= 0.6
  order by extensions.similarity(p.normalized_name, v_normalized) desc, p.created_at
  limit 1;
  if found then
    return query select v_id, 'TRIGRAM'::text, round(v_similarity, 3);
    return;
  end if;

  insert into public.products (name, normalized_name, gtin, variant, package_quantity, package_unit, base_unit, base_quantity, created_by)
  values (left(btrim(p_description), 200), v_normalized, p_gtin, v_parsed.variant, v_parsed.package_quantity,
          v_parsed.package_unit, v_parsed.base_unit, v_parsed.base_quantity, p_user_id)
  returning id into v_id;

  return query select v_id, 'CREATED'::text, 1.0::numeric;
end;
$$;

-- Row Level Security -------------------------------------------------------------------------------

alter table public.stores enable row level security;
alter table public.products enable row level security;
alter table public.product_aliases enable row level security;
alter table public.store_product_codes enable row level security;

create policy "stores: authenticated read" on public.stores for select to authenticated using (true);
create policy "products: authenticated read" on public.products for select to authenticated using (true);
create policy "product_aliases: authenticated read" on public.product_aliases for select to authenticated using (true);
create policy "store_product_codes: authenticated read" on public.store_product_codes for select to authenticated using (true);

revoke all on table public.stores, public.products, public.product_aliases, public.store_product_codes from anon;
revoke insert, update, delete on table public.stores, public.products, public.product_aliases, public.store_product_codes from authenticated;

revoke execute on function public.enrich_store(text, jsonb) from public, anon;
grant execute on function public.enrich_store(text, jsonb) to authenticated;
