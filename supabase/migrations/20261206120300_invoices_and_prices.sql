-- Purchases imported from NFC-e documents and the append-only price history derived from them.
-- Invoices and their items belong to a household; price records carry no personal data and are shared
-- by every signed-in user so that "where is it cheaper" works across families.
--
-- Rules from docs/business-rules.md: a document is imported once system-wide; the registry keeps only a
-- fingerprint of the access key (no plaintext, no owner) so the rule survives deletion of the personal
-- history; price observations are stored apart from the document and without any link to the account or
-- purchase that produced them.

create table public.invoice_fingerprints (
  fingerprint bytea primary key check (octet_length(fingerprint) = 32),
  first_imported_at timestamptz not null default now()
);

create or replace function private.access_key_fingerprint(p_key text)
returns bytea
language sql
immutable
set search_path = ''
as $$
  select extensions.digest('nfce:' || p_key, 'sha256');
$$;


create table public.invoices (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  imported_by uuid references public.profiles (id) on delete set null,
  access_key text not null unique check (access_key ~ '^[0-9]{44}$'),
  store_id uuid not null references public.stores (id),
  issued_at timestamptz not null,
  issued_at_source text not null check (issued_at_source in ('DOCUMENT', 'IMPORT')),
  items_total numeric(12, 2) not null check (items_total >= 0),
  discount_amount numeric(12, 2) not null default 0 check (discount_amount >= 0),
  other_amount numeric(12, 2) not null default 0 check (other_amount >= 0),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  items_count integer not null check (items_count > 0),
  source text not null check (source in ('HTML_MG', 'XML', 'MANUAL')),
  environment text not null default 'PRODUCTION' check (environment in ('PRODUCTION', 'HOMOLOGATION')),
  document_path text,
  created_at timestamptz not null default now()
);
create index invoices_household_issued_idx on public.invoices (household_id, issued_at desc);
create index invoices_store_idx on public.invoices (store_id);

create table public.invoice_items (
  id uuid primary key default gen_random_uuid(),
  invoice_id uuid not null references public.invoices (id) on delete cascade,
  line_number integer not null check (line_number > 0),
  store_code text,
  description text not null check (char_length(description) between 1 and 200),
  gtin text check (gtin ~ '^[0-9]{8,14}$'),
  quantity numeric(14, 4) not null check (quantity > 0),
  unit text not null check (char_length(unit) between 1 and 6),
  total_amount numeric(12, 2) not null check (total_amount >= 0),
  unit_price numeric(14, 4) not null check (unit_price >= 0),
  unit_price_source text not null check (unit_price_source in ('INFORMED', 'DERIVED')),
  product_id uuid references public.products (id) on delete set null,
  match_method text check (match_method in ('GTIN', 'STORE_CODE', 'ALIAS', 'EXACT_NAME', 'TRIGRAM', 'CREATED', 'MANUAL')),
  match_confidence numeric(4, 3),
  unique (invoice_id, line_number)
);
create index invoice_items_product_idx on public.invoice_items (product_id);

create table public.price_records (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.products (id) on delete cascade,
  store_id uuid not null references public.stores (id) on delete cascade,
  observed_at timestamptz not null,
  unit text not null,
  unit_price numeric(14, 4) not null check (unit_price >= 0),
  unit_price_source text not null check (unit_price_source in ('INFORMED', 'DERIVED')),
  base_unit text not null check (base_unit in ('KG', 'L', 'UN')),
  base_unit_price numeric(14, 4) not null check (base_unit_price >= 0),
  created_at timestamptz not null default now()
);
create index price_records_product_observed_idx on public.price_records (product_id, observed_at desc);
create index price_records_store_product_idx on public.price_records (store_id, product_id, observed_at desc);

-- Price history is never rewritten.
create or replace function private.protect_price_records()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'O histórico de preços não pode ser apagado.' using hint = 'PRICE_HISTORY_IMMUTABLE';
  end if;
  raise exception 'O histórico de preços não pode ser alterado.' using hint = 'PRICE_HISTORY_IMMUTABLE';
end;
$$;

create trigger price_records_protect before update or delete on public.price_records
  for each row execute function private.protect_price_records();

create or replace function private.is_invoice_member(p_invoice_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.invoices i
    join public.household_members m on m.household_id = i.household_id
    where i.id = p_invoice_id and m.user_id = auth.uid()
  );
$$;

-- Imports one NFC-e. Payload (all amounts in BRL, dot decimal separator):
-- {
--   "household_id": uuid, "access_key": "44 digits", "source": "HTML_MG" | "XML" | "MANUAL",
--   "environment": "PRODUCTION" | "HOMOLOGATION", "issued_at": timestamptz | null,
--   "store": { "cnpj", "legal_name", "trade_name", "street", "number", "neighborhood", "city", "uf", "postal_code" },
--   "items_total": 196.02, "discount_amount": 0, "other_amount": 0, "total_amount": 196.02,
--   "items": [ { "line_number": 1, "store_code": "123", "description": "BANANA PRATA", "gtin": null,
--                "quantity": 1.888, "unit": "KG", "total_amount": 33.95, "unit_price": null } ],
--   "document_path": "household-id/access-key.html" | null
-- }
-- Idempotent per access key within the household; a key already imported elsewhere (or imported and later
-- deleted) is rejected through the fingerprint registry. Returns {"invoice_id": uuid, "already_imported": bool}.
create or replace function public.import_invoice(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_household uuid;
  v_key text := p ->> 'access_key';
  v_existing public.invoices;
  v_items jsonb := p -> 'items';
  v_item jsonb;
  v_line integer;
  v_sum numeric;
  v_items_total numeric;
  v_discount numeric := coalesce((p ->> 'discount_amount')::numeric, 0);
  v_other numeric := coalesce((p ->> 'other_amount')::numeric, 0);
  v_total numeric := (p ->> 'total_amount')::numeric;
  v_issued timestamptz := (p ->> 'issued_at')::timestamptz;
  v_issued_source text := 'DOCUMENT';
  v_source text := coalesce(p ->> 'source', 'HTML_MG');
  v_environment text := coalesce(p ->> 'environment', 'PRODUCTION');
  v_store jsonb := coalesce(p -> 'store', '{}'::jsonb);
  v_store_cnpj text;
  v_store_id uuid;
  v_invoice_id uuid;
  v_description text;
  v_store_code text;
  v_gtin text;
  v_quantity numeric;
  v_item_total numeric;
  v_unit text;
  v_unit_price numeric;
  v_price_source text;
  v_match record;
  v_product public.products;
  v_base_unit text;
  v_base_price numeric;
  v_item_id uuid;
begin
  if v_user is null then
    raise exception 'Autenticação necessária.' using errcode = '42501', hint = 'UNAUTHENTICATED';
  end if;
  begin
    v_household := (p ->> 'household_id')::uuid;
  exception when others then
    v_household := null;
  end;
  if v_household is null or not private.is_household_member(v_household) then
    raise exception 'Você não faz parte desta família.' using errcode = '42501', hint = 'HOUSEHOLD_FORBIDDEN';
  end if;
  if v_key is null or not private.is_valid_access_key(v_key) then
    raise exception 'A chave de acesso da nota é inválida.' using hint = 'ACCESS_KEY_INVALID';
  end if;
  if substr(v_key, 21, 2) <> '65' then
    raise exception 'O documento não é uma NFC-e (cupom fiscal eletrônico).' using hint = 'NOT_NFCE';
  end if;
  if v_source not in ('HTML_MG', 'XML', 'MANUAL') or v_environment not in ('PRODUCTION', 'HOMOLOGATION') then
    raise exception 'Origem ou ambiente da nota inválidos.' using hint = 'INVOICE_SOURCE_INVALID';
  end if;

  select * into v_existing from public.invoices i where i.access_key = v_key;
  if found then
    if v_existing.household_id = v_household then
      return jsonb_build_object('invoice_id', v_existing.id, 'already_imported', true);
    end if;
    raise exception 'Esta nota já foi importada por outra conta.' using hint = 'INVOICE_ALREADY_IMPORTED';
  end if;
  if exists (select 1 from public.invoice_fingerprints f where f.fingerprint = private.access_key_fingerprint(v_key)) then
    raise exception 'Esta nota já foi importada antes e não pode ser registrada de novo.' using hint = 'INVOICE_ALREADY_IMPORTED';
  end if;

  if v_items is null or jsonb_typeof(v_items) <> 'array' or jsonb_array_length(v_items) = 0 then
    raise exception 'A nota não tem itens.' using hint = 'INVOICE_WITHOUT_ITEMS';
  end if;
  if jsonb_array_length(v_items) > 500 then
    raise exception 'A nota tem mais itens do que o suportado.' using hint = 'INVOICE_TOO_MANY_ITEMS';
  end if;
  if v_total is null or v_total < 0 or v_discount < 0 or v_other < 0 then
    raise exception 'Os totais da nota são inválidos.' using hint = 'INVOICE_TOTAL_INVALID';
  end if;

  select coalesce(sum((i ->> 'total_amount')::numeric), 0) into v_sum from jsonb_array_elements(v_items) as i;
  v_items_total := coalesce((p ->> 'items_total')::numeric, v_sum);
  if abs(v_sum - v_items_total) > 0.05 or abs(v_items_total - v_discount + v_other - v_total) > 0.05 then
    raise exception 'A soma dos itens (R$ %) não confere com o total da nota (R$ %).', to_char(v_sum, 'FM999G999G990D00'), to_char(v_total, 'FM999G999G990D00')
      using hint = 'INVOICE_TOTAL_MISMATCH';
  end if;

  if v_issued is null then
    v_issued := now();
    v_issued_source := 'IMPORT';
  elsif v_issued > now() + interval '1 day' then
    raise exception 'A data de emissão da nota está no futuro.' using hint = 'INVOICE_DATE_INVALID';
  end if;

  -- The issuer CNPJ is embedded in the access key (positions 7-20) and must agree with the store block.
  v_store_cnpj := regexp_replace(coalesce(v_store ->> 'cnpj', ''), '[^0-9]', '', 'g');
  if v_store_cnpj = '' then
    v_store := v_store || jsonb_build_object('cnpj', substr(v_key, 7, 14));
  elsif v_store_cnpj <> substr(v_key, 7, 14) then
    raise exception 'O CNPJ do estabelecimento não corresponde à chave de acesso.' using hint = 'STORE_CNPJ_MISMATCH';
  end if;
  v_store_id := private.upsert_store(v_store);

  insert into public.invoice_fingerprints (fingerprint) values (private.access_key_fingerprint(v_key));

  insert into public.invoices (household_id, imported_by, access_key, store_id, issued_at, issued_at_source, items_total,
                               discount_amount, other_amount, total_amount, items_count, source, environment, document_path)
  values (v_household, v_user, v_key, v_store_id, v_issued, v_issued_source, round(v_items_total, 2), round(v_discount, 2),
          round(v_other, 2), round(v_total, 2), jsonb_array_length(v_items), v_source, v_environment,
          nullif(btrim(p ->> 'document_path'), ''))
  returning id into v_invoice_id;

  for v_item, v_line in
    select e.value, e.ordinality from jsonb_array_elements(v_items) with ordinality as e(value, ordinality)
  loop
    v_description := left(btrim(coalesce(v_item ->> 'description', '')), 200);
    v_store_code := left(nullif(btrim(coalesce(v_item ->> 'store_code', '')), ''), 60);
    v_gtin := nullif(regexp_replace(coalesce(v_item ->> 'gtin', ''), '[^0-9]', '', 'g'), '');
    if v_gtin is not null and v_gtin !~ '^[0-9]{8,14}$' then
      v_gtin := null;
    end if;
    v_quantity := (v_item ->> 'quantity')::numeric;
    v_item_total := (v_item ->> 'total_amount')::numeric;
    v_unit := left(upper(btrim(coalesce(v_item ->> 'unit', 'UN'))), 6);
    if v_description = '' or v_quantity is null or v_quantity <= 0 or v_item_total is null or v_item_total < 0 or v_unit = '' then
      raise exception 'O item % da nota tem dados inválidos.', v_line using hint = 'INVOICE_ITEM_INVALID';
    end if;

    v_unit_price := (v_item ->> 'unit_price')::numeric;
    if v_unit_price is not null and v_unit_price >= 0 then
      v_price_source := 'INFORMED';
    else
      v_unit_price := round(v_item_total / v_quantity, 4);
      v_price_source := 'DERIVED';
    end if;

    select * into v_match from private.match_product(v_store_id, v_store_code, v_gtin, v_description, v_user);
    select * into v_product from public.products pr where pr.id = v_match.product_id;

    insert into public.invoice_items (invoice_id, line_number, store_code, description, gtin, quantity, unit, total_amount,
                                      unit_price, unit_price_source, product_id, match_method, match_confidence)
    values (v_invoice_id, v_line, v_store_code, v_description, v_gtin, v_quantity, v_unit, round(v_item_total, 2),
            v_unit_price, v_price_source, v_match.product_id, v_match.method, v_match.confidence)
    returning id into v_item_id;

    if v_store_code is not null then
      insert into public.store_product_codes (store_id, code, product_id, last_description)
      values (v_store_id, v_store_code, v_match.product_id, v_description)
      on conflict (store_id, code) do update set last_description = excluded.last_description, updated_at = now();
    end if;
    insert into public.product_aliases (normalized_alias, product_id, created_by)
    values (private.normalize_text(v_description), v_match.product_id, v_user)
    on conflict do nothing;
    if v_gtin is not null and v_product.gtin is null
       and not exists (select 1 from public.products pg where pg.gtin = v_gtin) then
      update public.products set gtin = v_gtin where id = v_product.id;
    end if;

    -- Normalized price per KG, L or unit, so 500 g and 1 kg packages compare.
    if v_unit in ('KG', 'KILO') then
      v_base_unit := 'KG'; v_base_price := v_unit_price;
    elsif v_unit in ('G', 'GR') then
      v_base_unit := 'KG'; v_base_price := v_unit_price * 1000;
    elsif v_unit in ('L', 'LT') then
      v_base_unit := 'L'; v_base_price := v_unit_price;
    elsif v_unit = 'ML' then
      v_base_unit := 'L'; v_base_price := v_unit_price * 1000;
    elsif v_product.base_unit is not null and v_product.base_quantity > 0 then
      v_base_unit := v_product.base_unit; v_base_price := v_unit_price / v_product.base_quantity;
    else
      v_base_unit := 'UN'; v_base_price := v_unit_price;
    end if;

    insert into public.price_records (product_id, store_id, observed_at, unit, unit_price, unit_price_source, base_unit, base_unit_price)
    values (v_match.product_id, v_store_id, v_issued, v_unit, v_unit_price, v_price_source, v_base_unit, round(v_base_price, 4));
  end loop;

  return jsonb_build_object('invoice_id', v_invoice_id, 'already_imported', false);
end;
$$;

-- Latest price of each product at each store, used by comparisons and the product screen.
create view public.product_latest_store_prices
with (security_invoker = true)
as
select distinct on (pr.product_id, pr.store_id)
  pr.product_id,
  pr.store_id,
  coalesce(s.trade_name, s.legal_name) as store_name,
  s.city as store_city,
  pr.observed_at,
  pr.unit,
  pr.unit_price,
  pr.unit_price_source,
  pr.base_unit,
  pr.base_unit_price
from public.price_records pr
join public.stores s on s.id = pr.store_id
order by pr.product_id, pr.store_id, pr.observed_at desc;

-- Summary of a product's price history inside a time window, with a confidence grade that reflects
-- how much evidence backs it.
create or replace function public.product_stats(p_product_id uuid, p_days integer default 90)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with recent as (
    select pr.*
    from public.price_records pr
    where pr.product_id = p_product_id
      and pr.observed_at >= now() - make_interval(days => greatest(coalesce(p_days, 90), 1))
  ),
  latest as (
    select r.unit_price, r.store_id, r.observed_at from recent r order by r.observed_at desc limit 1
  )
  select jsonb_build_object(
    'product_id', p_product_id,
    'window_days', greatest(coalesce(p_days, 90), 1),
    'records', (select count(*) from recent),
    'stores', (select count(distinct store_id) from recent),
    'min_price', (select min(unit_price) from recent),
    'max_price', (select max(unit_price) from recent),
    'avg_price', (select round(avg(unit_price), 2) from recent),
    'last_price', (select unit_price from latest),
    'last_store_id', (select store_id from latest),
    'last_observed_at', (select observed_at from latest),
    'confidence', case
      when (select count(*) from recent) >= 6 and (select count(distinct store_id) from recent) >= 2 then 'HIGH'
      when (select count(*) from recent) >= 3 then 'MEDIUM'
      else 'LOW'
    end
  );
$$;

-- Totals for the home screen: spend in the current month and the last purchase of the household.
create or replace function public.household_summary(p_household_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select case
    when not private.is_household_member(p_household_id) then null
    else jsonb_build_object(
      'month_total', coalesce((select sum(i.total_amount) from public.invoices i
                               where i.household_id = p_household_id and i.issued_at >= date_trunc('month', now())), 0),
      'month_invoices', (select count(*) from public.invoices i
                         where i.household_id = p_household_id and i.issued_at >= date_trunc('month', now())),
      'last_invoice_id', (select i.id from public.invoices i where i.household_id = p_household_id order by i.issued_at desc limit 1),
      'last_invoice_at', (select i.issued_at from public.invoices i where i.household_id = p_household_id order by i.issued_at desc limit 1),
      'last_invoice_total', (select i.total_amount from public.invoices i where i.household_id = p_household_id order by i.issued_at desc limit 1),
      'last_store_id', (select i.store_id from public.invoices i where i.household_id = p_household_id order by i.issued_at desc limit 1)
    )
  end;
$$;

-- Row Level Security -------------------------------------------------------------------------------

alter table public.invoices enable row level security;
alter table public.invoice_items enable row level security;
alter table public.price_records enable row level security;
alter table public.invoice_fingerprints enable row level security;

create policy "invoices: members read" on public.invoices
  for select to authenticated using (private.is_household_member(household_id));
create policy "invoices: members delete" on public.invoices
  for delete to authenticated using (private.is_household_member(household_id));

create policy "invoice_items: members read" on public.invoice_items
  for select to authenticated using (private.is_invoice_member(invoice_id));

create policy "price_records: authenticated read" on public.price_records
  for select to authenticated using (true);

revoke all on table public.invoices, public.invoice_items, public.price_records from anon;
revoke all on table public.invoice_fingerprints from anon, authenticated;
revoke insert, update on table public.invoices from authenticated;
revoke insert, update, delete on table public.invoice_items, public.price_records from authenticated;
revoke all on public.product_latest_store_prices from anon;
grant select on public.product_latest_store_prices to authenticated;

grant execute on function private.is_invoice_member(uuid) to authenticated;
revoke execute on function public.import_invoice(jsonb) from public, anon;
revoke execute on function public.product_stats(uuid, integer) from public, anon;
revoke execute on function public.household_summary(uuid) from public, anon;
grant execute on function public.import_invoice(jsonb) to authenticated;
grant execute on function public.product_stats(uuid, integer) to authenticated;
grant execute on function public.household_summary(uuid) to authenticated;
