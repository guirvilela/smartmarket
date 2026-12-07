-- One-tap suggestions for a shopping list: products the household keeps in its other lists and products it
-- has bought, ranked by familiarity and excluding what the list already has. Only the household's own
-- lists and purchases are consulted; other families' data never feeds the suggestions.
create or replace function public.suggest_list_products(p_list_id uuid, p_limit integer default 12)
returns table (
  product_id uuid,
  product_name text,
  unit text,
  in_other_lists integer,
  purchases integer,
  last_seen_at timestamptz
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_household_id uuid;
begin
  if not private.is_list_member(p_list_id) then
    raise exception 'Você não tem acesso a esta lista.' using errcode = '42501', hint = 'LIST_FORBIDDEN';
  end if;
  select l.household_id into v_household_id from public.shopping_lists l where l.id = p_list_id;
  return query
  with from_lists as (
    select
      li.product_id as pid,
      count(*)::integer as n,
      max(li.created_at) as last_at,
      (array_agg(li.unit order by li.created_at desc) filter (where li.unit is not null))[1] as unit_hint
    from public.shopping_list_items li
    join public.shopping_lists l on l.id = li.list_id
    where l.household_id = v_household_id
      and li.list_id <> p_list_id
      and li.product_id is not null
    group by li.product_id
  ),
  from_purchases as (
    select
      ii.product_id as pid,
      count(*)::integer as n,
      max(i.issued_at) as last_at,
      (array_agg(ii.unit order by i.issued_at desc))[1] as unit_hint
    from public.invoice_items ii
    join public.invoices i on i.id = ii.invoice_id
    where i.household_id = v_household_id
      and ii.product_id is not null
    group by ii.product_id
  )
  select
    p.id,
    p.name,
    coalesce(fp.unit_hint, fl.unit_hint),
    coalesce(fl.n, 0),
    coalesce(fp.n, 0),
    greatest(fl.last_at, fp.last_at)
  from public.products p
  left join from_lists fl on fl.pid = p.id
  left join from_purchases fp on fp.pid = p.id
  where (fl.pid is not null or fp.pid is not null)
    and not exists (
      select 1 from public.shopping_list_items li
      where li.list_id = p_list_id and li.product_id = p.id
    )
  order by
    (fl.pid is not null) desc,
    coalesce(fp.n, 0) desc,
    greatest(fl.last_at, fp.last_at) desc nulls last,
    p.name
  limit greatest(coalesce(p_limit, 12), 1);
end;
$$;

revoke execute on function public.suggest_list_products(uuid, integer) from public, anon;
grant execute on function public.suggest_list_products(uuid, integer) to authenticated;
