-- Shopping lists per household and the comparison that prices a list at each known store, always
-- reporting coverage: a store missing items is never presented as "cheaper".

create table public.shopping_lists (
  id uuid primary key default gen_random_uuid(),
  household_id uuid not null references public.households (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 80),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  archived_at timestamptz
);
create index shopping_lists_household_idx on public.shopping_lists (household_id, archived_at, created_at desc);

create table public.shopping_list_items (
  id uuid primary key default gen_random_uuid(),
  list_id uuid not null references public.shopping_lists (id) on delete cascade,
  product_id uuid references public.products (id) on delete set null,
  description text not null check (char_length(description) between 1 and 200),
  quantity numeric(12, 3) not null default 1 check (quantity > 0),
  unit text check (char_length(unit) between 1 and 6),
  checked boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index shopping_list_items_list_idx on public.shopping_list_items (list_id, position);

create trigger shopping_lists_set_updated_at before update on public.shopping_lists
  for each row execute function private.set_updated_at();

create or replace function private.is_list_member(p_list_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.shopping_lists l
    join public.household_members m on m.household_id = l.household_id
    where l.id = p_list_id and m.user_id = auth.uid()
  );
$$;

-- Prices a list at every store with recent prices for at least one of its products.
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
    coalesce(s.trade_name, s.legal_name),
    count(l.product_id)::integer,
    (select count(*) from items)::integer,
    ((select count(*) from items) - count(l.product_id))::integer,
    round(sum(l.unit_price * i.quantity), 2)
  from latest l
  join items i on i.product_id = l.product_id
  join public.stores s on s.id = l.store_id
  group by s.id, s.trade_name, s.legal_name
  order by count(l.product_id) desc, sum(l.unit_price * i.quantity) asc;
end;
$$;

-- Row Level Security -------------------------------------------------------------------------------

alter table public.shopping_lists enable row level security;
alter table public.shopping_list_items enable row level security;

create policy "shopping_lists: members read" on public.shopping_lists
  for select to authenticated using (private.is_household_member(household_id));
create policy "shopping_lists: members create" on public.shopping_lists
  for insert to authenticated with check (private.is_household_member(household_id) and created_by = (select auth.uid()));
create policy "shopping_lists: members update" on public.shopping_lists
  for update to authenticated using (private.is_household_member(household_id)) with check (private.is_household_member(household_id));
create policy "shopping_lists: members delete" on public.shopping_lists
  for delete to authenticated using (private.is_household_member(household_id));

create policy "shopping_list_items: members read" on public.shopping_list_items
  for select to authenticated using (private.is_list_member(list_id));
create policy "shopping_list_items: members create" on public.shopping_list_items
  for insert to authenticated with check (private.is_list_member(list_id));
create policy "shopping_list_items: members update" on public.shopping_list_items
  for update to authenticated using (private.is_list_member(list_id)) with check (private.is_list_member(list_id));
create policy "shopping_list_items: members delete" on public.shopping_list_items
  for delete to authenticated using (private.is_list_member(list_id));

revoke all on table public.shopping_lists, public.shopping_list_items from anon;

grant execute on function private.is_list_member(uuid) to authenticated;
revoke execute on function public.compare_shopping_list(uuid, integer) from public, anon;
grant execute on function public.compare_shopping_list(uuid, integer) to authenticated;
