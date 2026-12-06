-- Profiles mirror auth.users with the data the app displays. Households ("famílias" in the UI) group
-- the people who share purchases and lists; every user gets one on sign-up and may join another with an
-- invite code (never by CPF or name: see docs/adr/0003-supabase-backend.md).

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 80),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.households (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 60),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- user_id references profiles (not auth.users) so the Data API can embed profiles in membership queries.
create table public.household_members (
  household_id uuid not null references public.households (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  role text not null check (role in ('owner', 'member')),
  joined_at timestamptz not null default now(),
  primary key (household_id, user_id)
);
create index household_members_user_idx on public.household_members (user_id);

create table public.household_invites (
  code text primary key check (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  household_id uuid not null references public.households (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_by uuid references auth.users (id) on delete set null,
  used_at timestamptz
);
create index household_invites_household_idx on public.household_invites (household_id);

create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function private.set_updated_at();
create trigger households_set_updated_at before update on public.households
  for each row execute function private.set_updated_at();

-- Membership checks used by policies. SECURITY DEFINER so they can read household_members without
-- recursing into its own policies.
create or replace function private.is_household_member(p_household_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.household_members m
    where m.household_id = p_household_id and m.user_id = auth.uid()
  );
$$;

create or replace function private.household_role(p_household_id uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select m.role from public.household_members m
  where m.household_id = p_household_id and m.user_id = auth.uid();
$$;

create or replace function private.shares_household_with(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.household_members mine
    join public.household_members theirs on theirs.household_id = mine.household_id
    where mine.user_id = auth.uid() and theirs.user_id = p_user_id
  );
$$;

-- Every new household gets its creator as owner.
create or replace function private.add_household_owner()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.created_by is not null then
    insert into public.household_members (household_id, user_id, role)
    values (new.id, new.created_by, 'owner')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create trigger households_add_owner after insert on public.households
  for each row execute function private.add_household_owner();

-- Sign-up: create the profile and a personal household.
create or replace function private.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_display_name text;
begin
  v_display_name := nullif(btrim(coalesce(new.raw_user_meta_data ->> 'display_name', '')), '');
  if v_display_name is null then
    v_display_name := coalesce(nullif(split_part(coalesce(new.email, ''), '@', 1), ''), 'Usuário');
  end if;
  insert into public.profiles (id, display_name) values (new.id, left(v_display_name, 80));
  insert into public.households (name, created_by) values ('Minha família', new.id);
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function private.handle_new_user();

-- Accounts created before this migration ran (idempotent).
insert into public.profiles (id, display_name)
select u.id,
       left(coalesce(nullif(btrim(u.raw_user_meta_data ->> 'display_name'), ''),
                     nullif(split_part(coalesce(u.email, ''), '@', 1), ''), 'Usuário'), 80)
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id);

insert into public.households (name, created_by)
select 'Minha família', p.id
from public.profiles p
where not exists (select 1 from public.household_members m where m.user_id = p.id);

-- Row Level Security -------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.households enable row level security;
alter table public.household_members enable row level security;
alter table public.household_invites enable row level security;

create policy "profiles: read own and household peers" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()) or private.shares_household_with(id));

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy "households: members read" on public.households
  for select to authenticated
  using (private.is_household_member(id));

create policy "households: authenticated create" on public.households
  for insert to authenticated
  with check (created_by = (select auth.uid()));

create policy "households: owner updates" on public.households
  for update to authenticated
  using (private.household_role(id) = 'owner')
  with check (private.household_role(id) = 'owner');

create policy "households: owner deletes" on public.households
  for delete to authenticated
  using (private.household_role(id) = 'owner');

create policy "household_members: members read" on public.household_members
  for select to authenticated
  using (private.is_household_member(household_id));

create policy "household_members: leave or be removed by owner" on public.household_members
  for delete to authenticated
  using (
    (user_id = (select auth.uid()) and role <> 'owner')
    or (private.household_role(household_id) = 'owner' and user_id <> (select auth.uid()))
  );

create policy "household_invites: members read" on public.household_invites
  for select to authenticated
  using (private.is_household_member(household_id));

-- Functions exposed through the Data API ------------------------------------------------------------

-- Creates a single-use invite code valid for 7 days.
create or replace function public.create_household_invite(p_household_id uuid)
returns table (code text, expires_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_code text;
  v_bytes bytea;
  v_index integer;
begin
  if auth.uid() is null then
    raise exception 'Autenticação necessária.' using errcode = '42501', hint = 'UNAUTHENTICATED';
  end if;
  if not private.is_household_member(p_household_id) then
    raise exception 'Você não faz parte desta família.' using errcode = '42501', hint = 'HOUSEHOLD_FORBIDDEN';
  end if;

  loop
    v_bytes := extensions.gen_random_bytes(8);
    v_code := '';
    for v_index in 0..7 loop
      v_code := v_code || substr(v_alphabet, (get_byte(v_bytes, v_index) % 32) + 1, 1);
    end loop;
    exit when not exists (select 1 from public.household_invites i where i.code = v_code);
  end loop;

  insert into public.household_invites (code, household_id, created_by, expires_at)
  values (v_code, p_household_id, auth.uid(), now() + interval '7 days');

  return query select v_code, now() + interval '7 days';
end;
$$;

-- Joins the household behind an invite code. The caller's own personal household is removed when it
-- is still empty (no other members, no purchases), so a person who was invited ends up in one family.
create or replace function public.join_household(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_invite public.household_invites;
begin
  if v_user is null then
    raise exception 'Autenticação necessária.' using errcode = '42501', hint = 'UNAUTHENTICATED';
  end if;

  select * into v_invite
  from public.household_invites i
  where i.code = upper(btrim(coalesce(p_code, '')))
  for update;

  if not found then
    raise exception 'Código de convite não encontrado.' using hint = 'INVITE_NOT_FOUND';
  end if;
  if v_invite.used_at is not null then
    raise exception 'Este convite já foi usado.' using hint = 'INVITE_USED';
  end if;
  if v_invite.expires_at < now() then
    raise exception 'Este convite expirou. Peça um novo código.' using hint = 'INVITE_EXPIRED';
  end if;
  if exists (select 1 from public.household_members m where m.household_id = v_invite.household_id and m.user_id = v_user) then
    raise exception 'Você já faz parte desta família.' using hint = 'ALREADY_MEMBER';
  end if;

  insert into public.household_members (household_id, user_id, role)
  values (v_invite.household_id, v_user, 'member');

  update public.household_invites
  set used_by = v_user, used_at = now()
  where code = v_invite.code;

  delete from public.households h
  where h.created_by = v_user
    and h.id <> v_invite.household_id
    and not exists (select 1 from public.household_members m where m.household_id = h.id and m.user_id <> v_user)
    and not exists (select 1 from public.invoices inv where inv.household_id = h.id);

  return v_invite.household_id;
end;
$$;

-- Deny-by-default grants: anonymous callers get nothing; authenticated users read through policies and
-- write memberships only through the functions above.
revoke all on table public.profiles, public.households, public.household_members, public.household_invites from anon;
revoke insert, update, delete on table public.household_members, public.household_invites from authenticated;
revoke delete on table public.profiles from authenticated;

grant execute on function private.is_household_member(uuid) to authenticated;
grant execute on function private.household_role(uuid) to authenticated;
grant execute on function private.shares_household_with(uuid) to authenticated;

revoke execute on function public.create_household_invite(uuid) from public, anon;
revoke execute on function public.join_household(text) from public, anon;
grant execute on function public.create_household_invite(uuid) to authenticated;
grant execute on function public.join_household(text) to authenticated;
