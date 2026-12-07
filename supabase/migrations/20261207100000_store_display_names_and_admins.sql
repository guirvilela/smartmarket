-- Supermarkets get a display name ("Supermercado Alvorada"): receipts only carry the legal name and the
-- Receita's trade name is often blank. The name is shared by everyone, so only application administrators
-- set it. Administrators are flagged on the profile; members cannot grant themselves the role because the
-- role column is excluded from their update privilege.
alter table public.stores
  add column display_name text check (char_length(display_name) between 1 and 120);

alter table public.profiles
  add column role text not null default 'member' check (role in ('member', 'admin'));

revoke update on table public.profiles from authenticated;
grant update (display_name) on table public.profiles to authenticated;

create or replace function private.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.profiles p where p.id = auth.uid() and p.role = 'admin'
  );
$$;
grant execute on function private.is_admin() to authenticated;

-- Sets or clears (null/blank) the display name of a store. Administrators only.
create or replace function public.rename_store(p_store_id uuid, p_display_name text)
returns public.stores
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := nullif(btrim(coalesce(p_display_name, '')), '');
  v_store public.stores;
begin
  if auth.uid() is null then
    raise exception 'Faça login para continuar.' using errcode = '42501', hint = 'UNAUTHENTICATED';
  end if;
  if not private.is_admin() then
    raise exception 'Só administradores podem renomear supermercados.' using errcode = '42501', hint = 'STORE_RENAME_FORBIDDEN';
  end if;
  if char_length(coalesce(v_name, '')) > 120 then
    raise exception 'O apelido pode ter até 120 caracteres.' using errcode = '22023', hint = 'STORE_NAME_TOO_LONG';
  end if;
  update public.stores set display_name = v_name where id = p_store_id returning * into v_store;
  if not found then
    raise exception 'Supermercado não encontrado.' using errcode = 'P0002', hint = 'STORE_NOT_FOUND';
  end if;
  return v_store;
end;
$$;
revoke execute on function public.rename_store(uuid, text) from public, anon;
grant execute on function public.rename_store(uuid, text) to authenticated;

-- The display name wins wherever a store is named ------------------------------------------------------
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
  p.package_unit as product_package_unit
from public.price_records pr
join public.stores s on s.id = pr.store_id
join public.products p on p.id = pr.product_id
order by pr.product_id, pr.store_id, pr.observed_at desc;

create or replace function public.compare_shopping_list(p_list_id uuid, p_days integer default 90)
returns table (
  store_id uuid,
  store_name text,
  covered_items integer,
  total_items integer,
  missing_items integer,
  estimated_total numeric
)
language plpgsql
stable
set search_path = ''
as $$
begin
  if not private.is_list_member(p_list_id) then
    raise exception 'Você não tem acesso a esta lista.' using errcode = '42501', hint = 'LIST_FORBIDDEN';
  end if;
  return query
  with items as (
    select li.id, li.product_id, li.quantity
    from public.shopping_list_items li
    where li.list_id = p_list_id
  ),
  latest as (
    select distinct on (pr.product_id, pr.store_id) pr.product_id, pr.store_id, pr.unit_price
    from public.price_records pr
    join items i on i.product_id = pr.product_id
    where pr.observed_at >= now() - make_interval(days => greatest(coalesce(p_days, 90), 1))
    order by pr.product_id, pr.store_id, pr.observed_at desc
  )
  select
    s.id,
    coalesce(s.display_name, s.trade_name, s.legal_name),
    count(l.product_id)::integer,
    (select count(*) from items)::integer,
    ((select count(*) from items) - count(l.product_id))::integer,
    round(sum(l.unit_price * i.quantity), 2)
  from latest l
  join items i on i.product_id = l.product_id
  join public.stores s on s.id = l.store_id
  group by s.id, s.display_name, s.trade_name, s.legal_name
  order by count(l.product_id) desc, sum(l.unit_price * i.quantity) asc;
end;
$$;

-- The home screen shows the address too, so the function gains columns (hence drop + create).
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
    count(i.id)::integer,
    max(i.issued_at),
    (select count(distinct pr.product_id) from public.price_records pr where pr.store_id = s.id)::integer
  from public.stores s
  left join public.invoices i on i.store_id = s.id and i.household_id = p_household_id
  where private.is_household_member(p_household_id)
  group by s.id, s.display_name, s.trade_name, s.legal_name, s.city, s.uf, s.street, s.number, s.neighborhood
  having count(i.id) > 0 or exists (select 1 from public.price_records pr where pr.store_id = s.id)
  order by count(i.id) desc, max(i.issued_at) desc nulls last, coalesce(s.display_name, s.trade_name, s.legal_name);
$$;
revoke execute on function public.household_stores(uuid) from public, anon;
grant execute on function public.household_stores(uuid) to authenticated;
