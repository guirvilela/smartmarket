import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

import { requireSupabase } from '@/lib/supabase/client';
import { AppError, fromPostgrestError } from '@/lib/supabase/errors';
import type { ProductRow } from '@/lib/supabase/types';

export const PRODUCT_IMAGES_BUCKET = 'product-images';
/** Longest side of a stored product photo; enough for a full-width card on a phone. */
export const PRODUCT_IMAGE_MAX_SIDE = 640;

/** Storage object path for a new photo: the product's folder plus a timestamp, as the database expects. */
export function productImagePath(productId: string, now: number = Date.now()): string {
  return `${productId}/${now}.jpg`;
}

/** Public URL of a stored photo, or null when the product has none. */
export function productImageUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  return requireSupabase().storage.from(PRODUCT_IMAGES_BUCKET).getPublicUrl(path).data.publicUrl;
}

/** Lets the person pick from the gallery or shoot a photo; null when they cancel or deny permission. */
export async function pickProductPhoto(source: 'camera' | 'library'): Promise<string | null> {
  const permission =
    source === 'camera'
      ? await ImagePicker.requestCameraPermissionsAsync()
      : await ImagePicker.requestMediaLibraryPermissionsAsync();
  if (!permission.granted) {
    throw new AppError(
      'PERMISSION_DENIED',
      source === 'camera'
        ? 'Sem acesso à câmera. Libere a permissão nas configurações do celular.'
        : 'Sem acesso às fotos. Libere a permissão nas configurações do celular.'
    );
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.9,
  };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled) return null;
  return result.assets[0]?.uri ?? null;
}

/** Shrinks and re-encodes the picked image as JPEG; returns its bytes for the upload. */
export async function prepareProductPhoto(uri: string): Promise<Uint8Array> {
  const context = ImageManipulator.manipulate(uri);
  context.resize({ width: PRODUCT_IMAGE_MAX_SIDE });
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ compress: 0.82, format: SaveFormat.JPEG, base64: true });
  if (!saved.base64) throw new AppError('IMAGE_ENCODE_FAILED', 'Não deu para preparar a foto.');
  return base64ToBytes(saved.base64);
}

export function base64ToBytes(base64: string): Uint8Array {
  const binary = globalThis.atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

/**
 * Uploads a photo and points the product at it. Administrators only: the database refuses everyone else
 * (`PRODUCT_IMAGE_FORBIDDEN`), both for the upload and for the product update.
 */
export function useSetProductImage() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      productId,
      localUri,
    }: {
      productId: string;
      /** Null clears the photo (administrators). */
      localUri: string | null;
    }): Promise<ProductRow> => {
      const client = requireSupabase();
      let path: string | null = null;
      if (localUri) {
        const bytes = await prepareProductPhoto(localUri);
        path = productImagePath(productId);
        const { error: uploadError } = await client.storage
          .from(PRODUCT_IMAGES_BUCKET)
          .upload(path, bytes, { contentType: 'image/jpeg', upsert: false });
        if (uploadError) {
          throw new AppError('IMAGE_UPLOAD_FAILED', 'Não deu para enviar a foto. Tente de novo.', {
            cause: uploadError,
          });
        }
      }
      const { data, error } = await client.rpc('set_product_image', {
        p_product_id: productId,
        p_path: path ?? '',
      });
      if (error) throw fromPostgrestError(error);
      return data;
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: ['stores'] });
      queryClient.invalidateQueries({ queryKey: ['lists'] });
    },
  });
}
