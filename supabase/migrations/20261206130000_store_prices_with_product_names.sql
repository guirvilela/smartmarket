-- The store screen lists every product with a recent price at that store; carrying the product name in
-- the view avoids a second round trip from the app. Columns are appended, so dependents keep working.
create or replace view public.product_latest_store_prices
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
  pr.base_unit_price,
  p.name as product_name,
  p.package_quantity as product_package_quantity,
  p.package_unit as product_package_unit
from public.price_records pr
join public.stores s on s.id = pr.store_id
join public.products p on p.id = pr.product_id
order by pr.product_id, pr.store_id, pr.observed_at desc;

-- Stores ranked by how recently and how often they appear in price records, for the home screen when no
-- list exists yet and for the store picker.
create or replace function public.household_stores(p_household_id uuid)
returns table (
  store_id uuid,
  store_name text,
  store_city text,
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
    coalesce(s.trade_name, s.legal_name),
    s.city,
    count(i.id)::integer,
    max(i.issued_at),
    (select count(distinct pr.product_id) from public.price_records pr where pr.store_id = s.id)::integer
  from public.stores s
  left join public.invoices i on i.store_id = s.id and i.household_id = p_household_id
  where private.is_household_member(p_household_id)
  group by s.id, s.trade_name, s.legal_name, s.city
  having count(i.id) > 0 or exists (select 1 from public.price_records pr where pr.store_id = s.id)
  order by count(i.id) desc, max(i.issued_at) desc nulls last, coalesce(s.trade_name, s.legal_name);
$$;

revoke execute on function public.household_stores(uuid) from public, anon;
grant execute on function public.household_stores(uuid) to authenticated;
