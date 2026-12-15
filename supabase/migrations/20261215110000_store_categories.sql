-- Store category (supermarket, pharmacy, bakery…), derived from the CNAE BrasilAPI returns for the
-- CNPJ (the app maps CNAE to this fixed set in features/stores/categories.ts). Nullable: existing and
-- not-yet-enriched stores keep working with no category, read as "estabelecimento" in the UI.
alter table public.stores
  add column category text check (category in ('SUPERMARKET', 'PHARMACY', 'BAKERY', 'GROCERY', 'CONVENIENCE', 'OTHER')),
  add column cnae_code text,
  add column cnae_description text;

-- enrich_store already takes an arbitrary BrasilAPI-shaped payload; it now also reads the category the
-- app derived from the CNAE, plus the CNAE itself (kept for transparency/debugging, not shown in the UI).
-- Everything else is identical to the previous version.
create or replace function public.enrich_store(p_cnpj text, p_data jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_cnpj text := regexp_replace(coalesce(p_cnpj, ''), '[^0-9]', '', 'g');
  v_category text := nullif(upper(btrim(p_data ->> 'category')), '');
begin
  if auth.uid() is null then
    raise exception 'Autenticação necessária.' using errcode = '42501', hint = 'UNAUTHENTICATED';
  end if;
  if v_cnpj !~ '^[0-9]{14}$' then
    raise exception 'O CNPJ do estabelecimento é inválido.' using hint = 'STORE_CNPJ_INVALID';
  end if;
  if v_category is not null
     and v_category not in ('SUPERMARKET', 'PHARMACY', 'BAKERY', 'GROCERY', 'CONVENIENCE', 'OTHER') then
    raise exception 'Categoria do estabelecimento é inválida.' using hint = 'STORE_CATEGORY_INVALID';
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
    category = coalesce(v_category, s.category),
    cnae_code = coalesce(nullif(btrim(p_data ->> 'cnae_code'), ''), s.cnae_code),
    cnae_description = coalesce(nullif(btrim(p_data ->> 'cnae_description'), ''), s.cnae_description),
    source = 'BRASILAPI',
    enriched_at = now()
  where s.cnpj = v_cnpj;

  if not found then
    raise exception 'Estabelecimento não encontrado.' using hint = 'STORE_NOT_FOUND';
  end if;
end;
$$;

-- Carries category through so the home screen can filter by establishment type without a second round
-- trip (store_uf is already returned). The column set otherwise changed last in
-- 20261207100000_store_display_names_and_admins.sql (display name, address); changing it again needs
-- drop + create, same as that migration.
drop function public.household_stores(uuid);
create function public.household_stores(p_household_id uuid)
returns table (
  store_id uuid,
  store_name text,
  store_city text,
  store_uf text,
  store_street text,
  store_number text,
  store_neighborhood text,
  store_category text,
  purchases integer,
  last_purchase_at timestamptz,
  priced_products integer
)
language sql
stable
set search_path = ''
as $$
  select
    s.id,
    coalesce(s.display_name, s.trade_name, s.legal_name),
    s.city,
    s.uf,
    s.street,
    s.number,
    s.neighborhood,
    s.category,
    count(i.id)::integer,
    max(i.issued_at),
    (select count(distinct pr.product_id) from public.price_records pr where pr.store_id = s.id)::integer
  from public.stores s
  left join public.invoices i on i.store_id = s.id and i.household_id = p_household_id
  where private.is_household_member(p_household_id)
  group by s.id, s.display_name, s.trade_name, s.legal_name, s.city, s.uf, s.street, s.number,
    s.neighborhood, s.category
  having count(i.id) > 0 or exists (select 1 from public.price_records pr where pr.store_id = s.id)
  order by count(i.id) desc, max(i.issued_at) desc nulls last, coalesce(s.display_name, s.trade_name, s.legal_name);
$$;

revoke execute on function public.household_stores(uuid) from public, anon;
grant execute on function public.household_stores(uuid) to authenticated;

-- Same addition (category, UF) on the per-store price view, for cross-category comparisons later. The
-- view last gained a column (product_image_path) in
-- 20261208100000_one_household_visibility_and_product_images.sql; appended, so dependents keep working.
create or replace view public.product_latest_store_prices
with (security_invoker = true)
as
select distinct on (pr.product_id, pr.store_id)
  pr.product_id,
  pr.store_id,
  coalesce(s.display_name, s.trade_name, s.legal_name) as store_name,
  s.city as store_city,
  pr.observed_at,
  pr.unit,
  pr.unit_price,
  pr.unit_price_source,
  pr.base_unit,
  pr.base_unit_price,
  p.name as product_name,
  p.package_quantity as product_package_quantity,
  p.package_unit as product_package_unit,
  p.image_path as product_image_path,
  s.uf as store_uf,
  s.category as store_category
from public.price_records pr
join public.stores s on s.id = pr.store_id
join public.products p on p.id = pr.product_id
order by pr.product_id, pr.store_id, pr.observed_at desc;
