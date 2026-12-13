-- Receipts read from the São Paulo portal are stored with their own source, HTML_SP, instead of
-- being recorded as Minas Gerais (HTML_MG). The table check and import_invoice accept the new value;
-- import_invoice is otherwise identical to the previous version.
alter table public.invoices drop constraint if exists invoices_source_check;
alter table public.invoices
  add constraint invoices_source_check check (source in ('HTML_MG', 'HTML_SP', 'XML', 'MANUAL'));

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
  if v_source not in ('HTML_MG', 'HTML_SP', 'XML', 'MANUAL') or v_environment not in ('PRODUCTION', 'HOMOLOGATION') then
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
