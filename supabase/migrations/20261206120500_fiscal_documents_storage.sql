-- Raw fiscal documents (HTML captured from the UF portal, or XML) live in a private Storage bucket,
-- apart from the price tables, under "<household_id>/<access_key>.<ext>". Supabase Storage encrypts
-- objects at rest; the app removes consumer identification (CPF, e-mail) before uploading.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fiscal-documents', 'fiscal-documents', false, 2097152, array['text/html', 'application/xml', 'text/xml', 'text/plain'])
on conflict (id) do nothing;

-- True when the object path starts with a household the caller belongs to.
create or replace function private.is_household_document(p_object_name text)
returns boolean
language plpgsql
stable
set search_path = ''
as $$
declare
  v_folder text := (storage.foldername(p_object_name))[1];
begin
  if v_folder is null or v_folder !~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    return false;
  end if;
  return private.is_household_member(v_folder::uuid);
end;
$$;

grant execute on function private.is_household_document(text) to authenticated;

create policy "fiscal documents: members read" on storage.objects
  for select to authenticated
  using (bucket_id = 'fiscal-documents' and private.is_household_document(name));

create policy "fiscal documents: members upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'fiscal-documents' and private.is_household_document(name));

create policy "fiscal documents: members replace" on storage.objects
  for update to authenticated
  using (bucket_id = 'fiscal-documents' and private.is_household_document(name))
  with check (bucket_id = 'fiscal-documents' and private.is_household_document(name));

create policy "fiscal documents: members delete" on storage.objects
  for delete to authenticated
  using (bucket_id = 'fiscal-documents' and private.is_household_document(name));
