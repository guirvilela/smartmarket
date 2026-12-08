-- Product photos are curated: only application administrators add, replace or remove them. The bucket
-- stays public for reading (thumbnails everywhere), but uploads need the admin role too.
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
  if not private.is_admin() then
    raise exception 'Só administradores podem mexer nas fotos dos produtos.' using errcode = '42501', hint = 'PRODUCT_IMAGE_FORBIDDEN';
  end if;
  select * into v_product from public.products p where p.id = p_product_id;
  if not found then
    raise exception 'Produto não encontrado.' using errcode = 'P0002', hint = 'PRODUCT_NOT_FOUND';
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

drop policy "product images: members upload" on storage.objects;
create policy "product images: admins upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'product-images' and private.is_admin() and private.is_product_image_path(name));
