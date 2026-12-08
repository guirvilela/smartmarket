-- Three product rules, one migration:
--  1. A person belongs to exactly one household. Joining another family moves the person's purchases and
--     lists along and removes the household left behind; leaving a family creates a fresh personal one.
--  2. Purchases and lists are FAMILY (everyone in the household) or PERSONAL (only who created them).
--     Prices still feed the shared catalog either way; only the purchase record is private.
--  3. Products may have one photo. Anyone can add the first photo of a product; administrators can
--     replace or remove it. Files live in the public bucket "product-images".

-- 1. One household per person -------------------------------------------------------------------------

create or replace function public.rename_household(p_household_id uuid, p_name text)
returns public.households
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_name text := left(btrim(coalesce(p_name, '')), 60);
  v_household public.households;
begin
  if auth.uid() is null then
    raise exception 'Faça login para continuar.' using errcode = '42501', hint = 'UNAUTHENTICATED';
  end if;
  if private.household_role(p_household_id) <> 'owner' then
    raise exception 'Só quem administra a família pode renomeá-la.' using errcode = '42501', hint = 'HOUSEHOLD_FORBIDDEN';
  end if;
  if char_length(v_name) < 2 then
    raise exception 'Dê um nome à família com pelo menos 2 letras.' using errcode = '22023', hint = 'HOUSEHOLD_NAME_INVALID';
  end if;
  update public.households set name = v_name where id = p_household_id returning * into v_household;
  return v_household;
end;
$$;
revoke execute on function public.rename_household(uuid, text) from public, anon;
grant execute on function public.rename_household(uuid, text) to authenticated;

-- Invites come from the household's administrator only, and only once the family has a real name.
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
  v_name text;
begin
  if auth.uid() is null then
    raise exception 'Autenticação necessária.' using errcode = '42501', hint = 'UNAUTHENTICATED';
  end if;
  if private.household_role(p_household_id) <> 'owner' then
    raise exception 'Só quem administra a família pode convidar pessoas.' using errcode = '42501', hint = 'HOUSEHOLD_FORBIDDEN';
  end if;
  select h.name into v_name from public.households h where h.id = p_household_id;
  if v_name is null or v_name = 'Minha família' then
    raise exception 'Dê um nome à família antes de convidar pessoas.' using errcode = '22023', hint = 'HOUSEHOLD_UNNAMED';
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

-- Joining moves the person (with their purchases and lists) into the invited household. Someone who
-- administers a family with other members cannot leave them behind this way.
create or replace function public.join_household(p_code text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_invite public.household_invites;
  v_current record;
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
  for v_current in
    select m.household_id, m.role,
           (select count(*) from public.household_members o where o.household_id = m.household_id and o.user_id <> v_user) as others
    from public.household_members m
    where m.user_id = v_user
  loop
    if v_current.role = 'owner' and v_current.others > 0 then
      raise exception 'Você administra uma família com outras pessoas. Remova os membros antes de entrar em outra família.'
        using errcode = '22023', hint = 'HOUSEHOLD_HAS_MEMBERS';
    end if;
  end loop;

  insert into public.household_members (household_id, user_id, role)
  values (v_invite.household_id, v_user, 'member');
  update public.household_invites
  set used_by = v_user, used_at = now()
  where code = v_invite.code;

  -- What the person imported or created comes along; the empty household left behind goes away.
  for v_current in
    select m.household_id from public.household_members m
    where m.user_id = v_user and m.household_id <> v_invite.household_id
  loop
    update public.invoices set household_id = v_invite.household_id
      where household_id = v_current.household_id and imported_by = v_user;
    update public.shopping_lists set household_id = v_invite.household_id
      where household_id = v_current.household_id and created_by = v_user;
    delete from public.household_members where household_id = v_current.household_id and user_id = v_user;
    delete from public.households h
      where h.id = v_current.household_id
        and not exists (select 1 from public.household_members m where m.household_id = h.id);
  end loop;
  return v_invite.household_id;
end;
$$;

-- Leaves the current family (members only) and starts a fresh personal household, taking along what the
-- person imported or created.
create or replace function public.leave_household(p_household_id uuid)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := auth.uid();
  v_role text;
  v_new uuid;
begin
  if v_user is null then
    raise exception 'Autenticação necessária.' using errcode = '42501', hint = 'UNAUTHENTICATED';
  end if;
  select m.role into v_role from public.household_members m where m.household_id = p_household_id and m.user_id = v_user;
  if v_role is null then
    raise exception 'Você não faz parte desta família.' using errcode = '42501', hint = 'HOUSEHOLD_FORBIDDEN';
  end if;
  if v_role = 'owner' then
    raise exception 'Quem administra a família não pode sair dela.' using errcode = '22023', hint = 'OWNER_CANNOT_LEAVE';
  end if;
  insert into public.households (name, created_by) values ('Minha família', v_user) returning id into v_new;
  update public.invoices set household_id = v_new where household_id = p_household_id and imported_by = v_user;
  update public.shopping_lists set household_id = v_new where household_id = p_household_id and created_by = v_user;
  delete from public.household_members where household_id = p_household_id and user_id = v_user;
  return v_new;
end;
$$;
revoke execute on function public.leave_household(uuid) from public, anon;
grant execute on function public.leave_household(uuid) to authenticated;

-- 2. Personal and family visibility -------------------------------------------------------------------

alter table public.invoices
  add column visibility text not null default 'FAMILY' check (visibility in ('FAMILY', 'PERSONAL'));
alter table public.shopping_lists
  add column visibility text not null default 'FAMILY' check (visibility in ('FAMILY', 'PERSONAL'));

create or replace function private.can_see_invoice(p_household_id uuid, p_imported_by uuid, p_visibility text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.is_household_member(p_household_id)
    and (p_visibility = 'FAMILY' or p_imported_by = (select auth.uid()));
$$;
grant execute on function private.can_see_invoice(uuid, uuid, text) to authenticated;

create or replace function private.can_see_list(p_household_id uuid, p_created_by uuid, p_visibility text)
returns boolean
language sql
stable
set search_path = ''
as $$
  select private.is_household_member(p_household_id)
    and (p_visibility = 'FAMILY' or p_created_by = (select auth.uid()));
$$;
grant execute on function private.can_see_list(uuid, uuid, text) to authenticated;

drop policy "invoices: members read" on public.invoices;
drop policy "invoices: members delete" on public.invoices;
create policy "invoices: visible to members" on public.invoices
  for select to authenticated using (private.can_see_invoice(household_id, imported_by, visibility));
create policy "invoices: visible members delete" on public.invoices
  for delete to authenticated using (private.can_see_invoice(household_id, imported_by, visibility));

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
    where i.id = p_invoice_id
      and m.user_id = auth.uid()
      and (i.visibility = 'FAMILY' or i.imported_by = auth.uid())
  );
$$;

drop policy "shopping_lists: members read" on public.shopping_lists;
drop policy "shopping_lists: members update" on public.shopping_lists;
drop policy "shopping_lists: members delete" on public.shopping_lists;
create policy "shopping_lists: visible to members" on public.shopping_lists
  for select to authenticated using (private.can_see_list(household_id, created_by, visibility));
create policy "shopping_lists: visible members update" on public.shopping_lists
  for update to authenticated
  using (private.can_see_list(household_id, created_by, visibility))
  with check (private.can_see_list(household_id, created_by, visibility));
create policy "shopping_lists: visible members delete" on public.shopping_lists
  for delete to authenticated using (private.can_see_list(household_id, created_by, visibility));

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
    where l.id = p_list_id
      and m.user_id = auth.uid()
      and (l.visibility = 'FAMILY' or l.created_by = auth.uid())
  );
$$;

-- Documents of personal purchases are private too: the bucket policy delegates to the invoice row.
create or replace function private.is_household_document(p_object_name text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_folder text := (storage.foldername(p_object_name))[1];
  v_key text := regexp_replace(split_part(p_object_name, '/', 2), '\.[a-z]+$', '');
  v_household uuid;
begin
  begin
    v_household := v_folder::uuid;
  exception when others then
    return false;
  end;
  if not private.is_household_member(v_household) then
    return false;
  end if;
  -- Uploads happen before the invoice row exists; afterwards the row decides who may read the file.
  return not exists (
    select 1 from public.invoices i
    where i.access_key = v_key and i.visibility = 'PERSONAL' and i.imported_by <> auth.uid()
  );
end;
$$;

-- import_invoice reads "visibility" from the payload (default FAMILY). The duplicate branch hides who
-- imported a personal purchase: the caller learns only that the receipt is taken.
create or replace function private.invoice_visibility(p jsonb)
returns text
language sql
immutable
set search_path = ''
as $$
  select case when upper(coalesce(p ->> 'visibility', 'FAMILY')) = 'PERSONAL' then 'PERSONAL' else 'FAMILY' end;
$$;
grant execute on function private.invoice_visibility(jsonb) to authenticated;

-- 3. Product photos ----------------------------------------------------------------------------------

alter table public.products
  add column image_path text,
  add column image_updated_at timestamptz,
  add column image_updated_by uuid references auth.users (id) on delete set null;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('product-images', 'product-images', true, 1048576, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

-- Paths are "<product id>/<timestamp>.jpg"; only a real product id opens a folder.
create or replace function private.is_product_image_path(p_object_name text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_product uuid;
begin
  begin
    v_product := ((storage.foldername(p_object_name))[1])::uuid;
  exception when others then
    return false;
  end;
  return exists (select 1 from public.products p where p.id = v_product);
end;
$$;
grant execute on function private.is_product_image_path(text) to authenticated;

create policy "product images: public read" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'product-images');
create policy "product images: members upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and private.is_product_image_path(name));
create policy "product images: admins replace" on storage.objects
  for update to authenticated
  using (bucket_id = 'product-images' and private.is_admin())
  with check (bucket_id = 'product-images' and private.is_admin());
create policy "product images: admins remove" on storage.objects
  for delete to authenticated
  using (bucket_id = 'product-images' and private.is_admin());

-- Points a product at an uploaded photo (null clears it). The first photo may come from anyone;
-- replacing or clearing is for administrators.
create or replace function public.set_product_image(p_product_id uuid, p_path text)
returns public.products
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_path text := nullif(btrim(coalesce(p_path, '')), '');
  v_product public.products;
begin
  if auth.uid() is null then
    raise exception 'Faça login para continuar.' using errcode = '42501', hint = 'UNAUTHENTICATED';
  end if;
  select * into v_product from public.products p where p.id = p_product_id;
  if not found then
    raise exception 'Produto não encontrado.' using errcode = 'P0002', hint = 'PRODUCT_NOT_FOUND';
  end if;
  if v_product.image_path is not null and not private.is_admin() then
    raise exception 'Este produto já tem foto. Só administradores podem trocá-la.' using errcode = '42501', hint = 'PRODUCT_IMAGE_LOCKED';
  end if;
  if v_path is not null and (v_path !~ ('^' || p_product_id::text || '/[0-9]+\.(jpg|jpeg|png|webp)$')) then
    raise exception 'Caminho de imagem inválido.' using errcode = '22023', hint = 'PRODUCT_IMAGE_PATH_INVALID';
  end if;
  update public.products
  set image_path = v_path, image_updated_at = now(), image_updated_by = auth.uid()
  where id = p_product_id
  returning * into v_product;
  return v_product;
end;
$$;
revoke execute on function public.set_product_image(uuid, text) from public, anon;
grant execute on function public.set_product_image(uuid, text) to authenticated;

-- The store screen shows thumbnails: the view carries the path (appended column keeps dependents working).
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
  p.image_path as product_image_path
from public.price_records pr
join public.stores s on s.id = pr.store_id
join public.products p on p.id = pr.product_id
order by pr.product_id, pr.store_id, pr.observed_at desc;


-- import_invoice, now storing the visibility chosen at import time (payload key "visibility").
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
  v_visibility text := private.invoice_visibility(p);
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
    -- Same household and visible to the caller: idempotent. A personal purchase of someone else is
    -- reported like a receipt taken by another account, without revealing whose.
    if v_existing.household_id = v_household and (v_existing.visibility = 'FAMILY' or v_existing.imported_by = v_user) then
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
                               discount_amount, other_amount, total_amount, items_count, source, environment, document_path,
                               visibility)
  values (v_household, v_user, v_key, v_store_id, v_issued, v_issued_source, round(v_items_total, 2), round(v_discount, 2),
          round(v_other, 2), round(v_total, 2), jsonb_array_length(v_items), v_source, v_environment,
          nullif(btrim(p ->> 'document_path'), ''), v_visibility)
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
