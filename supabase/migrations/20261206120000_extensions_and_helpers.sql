-- Extensions used by product matching and text normalization. Supabase installs extensions in the
-- "extensions" schema; functions below reference them with that schema explicitly because every
-- function in this project runs with an empty search_path.
create extension if not exists pg_trgm with schema extensions;
create extension if not exists unaccent with schema extensions;
create extension if not exists pgcrypto with schema extensions;

-- Helpers that must not be callable through the Data API live in "private" (PostgREST only exposes
-- "public"). Row Level Security policies evaluated as the "authenticated" role still need to execute them.
create schema if not exists private;
grant usage on schema private to authenticated;

-- Upper-case, accent-free, alphanumeric-only text with single spaces: the key used for alias lookup
-- and trigram similarity. "AÇÚCAR UNIÃO 1KG" -> "ACUCAR UNIAO 1KG".
create or replace function private.normalize_text(p_text text)
returns text
language sql
stable
set search_path = ''
as $$
  select nullif(
    btrim(regexp_replace(
      upper(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p_text, ''))),
      '[^A-Z0-9]+', ' ', 'g')),
    '');
$$;

-- Extracts packaging and variant tokens from a product description.
--   "LEITE INTEGRAL ITAMBE 1L"   -> package 1 L,    base 1 L,      variant INTEGRAL
--   "REFRIG COCA COLA ZERO 2L"   -> package 2 L,    base 2 L,      variant ZERO
--   "ARROZ TIO JOAO 5KG"         -> package 5 KG,   base 5 KG,     variant null
--   "IOGURTE DESNATADO 170G"     -> package 170 G,  base 0.17 KG,  variant DESNATADO
--   "BANANA PRATA"               -> no package,     base null,     variant null
-- Products that differ in variant or package never match each other.
create or replace function private.parse_description(p_description text)
returns table (
  package_quantity numeric,
  package_unit text,
  base_unit text,
  base_quantity numeric,
  variant text
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_upper text := upper(extensions.unaccent('extensions.unaccent'::regdictionary, coalesce(p_description, '')));
  v_padded text := ' ' || coalesce(private.normalize_text(p_description), '') || ' ';
  v_match text[];
  v_quantity numeric;
  v_unit text;
  v_tokens text[] := '{}';
  v_token text;
begin
  -- Last "<number><unit>" occurrence wins: packaging is usually the final token of a description.
  for v_match in
    select m
    from regexp_matches(v_upper, '(?<![A-Z0-9])(\d+(?:[.,]\d+)?)\s*(KGS?|GRS?|G|LTS?|LITROS?|L|ML|UNID|UND|UN)(?![A-Z])', 'g') as m
  loop
    v_quantity := replace(v_match[1], ',', '.')::numeric;
    v_unit := v_match[2];
  end loop;

  if v_quantity is not null and v_quantity > 0 then
    package_quantity := v_quantity;
    package_unit := case
      when v_unit in ('KG', 'KGS') then 'KG'
      when v_unit in ('G', 'GR', 'GRS') then 'G'
      when v_unit in ('L', 'LT', 'LTS', 'LITRO', 'LITROS') then 'L'
      when v_unit = 'ML' then 'ML'
      else 'UN'
    end;
    base_unit := case package_unit when 'KG' then 'KG' when 'G' then 'KG' when 'L' then 'L' when 'ML' then 'L' else 'UN' end;
    base_quantity := case package_unit when 'G' then v_quantity / 1000 when 'ML' then v_quantity / 1000 else v_quantity end;
  end if;

  v_padded := replace(v_padded, ' SEMI DESNATADO ', ' SEMIDESNATADO ');
  foreach v_token in array array['ZERO', 'DIET', 'LIGHT', 'INTEGRAL', 'DESNATADO', 'SEMIDESNATADO',
                                 'SEM LACTOSE', 'SEM ACUCAR', 'SEM GLUTEN', 'ORGANICO'] loop
    if position(' ' || v_token || ' ' in v_padded) > 0 then
      v_tokens := array_append(v_tokens, v_token);
    end if;
  end loop;
  if cardinality(v_tokens) > 0 then
    select string_agg(t, ' ' order by t) into variant from unnest(v_tokens) as t;
  end if;

  return next;
end;
$$;

-- Modulo 11 check digit of a 44-digit NF-e/NFC-e access key (weights 2..9 from the right; remainders
-- 0 and 1 map to 0).
create or replace function private.access_key_check_digit(p_first43 text)
returns integer
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_sum integer := 0;
  v_weight integer := 2;
  v_index integer;
begin
  if p_first43 !~ '^[0-9]{43}$' then
    raise exception 'access key prefix must have 43 digits';
  end if;
  for v_index in reverse 43..1 loop
    v_sum := v_sum + substr(p_first43, v_index, 1)::integer * v_weight;
    v_weight := case when v_weight = 9 then 2 else v_weight + 1 end;
  end loop;
  return case when v_sum % 11 < 2 then 0 else 11 - (v_sum % 11) end;
end;
$$;

create or replace function private.is_valid_access_key(p_key text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case
    when p_key !~ '^[0-9]{44}$' then false
    when substr(p_key, 1, 2) not in ('11','12','13','14','15','16','17','21','22','23','24','25','26','27',
                                      '28','29','31','32','33','35','41','42','43','50','51','52','53') then false
    when substr(p_key, 5, 2)::integer not between 1 and 12 then false
    when substr(p_key, 21, 2) not in ('55', '65') then false
    else private.access_key_check_digit(substr(p_key, 1, 43)) = substr(p_key, 44, 1)::integer
  end;
$$;

create or replace function private.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

grant execute on function private.normalize_text(text) to authenticated;
grant execute on function private.parse_description(text) to authenticated;
grant execute on function private.is_valid_access_key(text) to authenticated;
