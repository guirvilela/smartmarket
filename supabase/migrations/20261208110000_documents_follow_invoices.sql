-- Fiscal documents are stored under the household folder that imported them. Since a person can now move
-- to another family (taking their purchases along), access to a document follows the purchase row rather
-- than the folder: whoever can see the invoice can read its document. Before the row exists (the upload
-- happens first), the folder must be a household the person belongs to.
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
  v_invoice public.invoices;
begin
  select * into v_invoice from public.invoices i where i.access_key = v_key;
  if found then
    return private.can_see_invoice(v_invoice.household_id, v_invoice.imported_by, v_invoice.visibility);
  end if;
  begin
    v_household := v_folder::uuid;
  exception when others then
    return false;
  end;
  return private.is_household_member(v_household);
end;
$$;
