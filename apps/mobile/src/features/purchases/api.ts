import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import { useAuthSession } from '@/features/auth/auth-session';
import { redactPersonalData, type NfceQrCode, type Receipt } from '@/features/fiscal';
import { householdKeys } from '@/features/households/api';
import { listKeys } from '@/features/lists/api';
import { storeKeys } from '@/features/stores/api';
import type { Visibility } from '@/features/visibility';
import { requireSupabase } from '@/lib/supabase/client';
import type {
  ImportInvoiceResult,
  InvoiceItemRow,
  InvoiceRow,
  InvoiceSource,
  Json,
  ProductRow,
  StoreRow,
} from '@/lib/supabase/types';
import { AppError, fromPostgrestError } from '@/lib/supabase/errors';

export type PurchaseListEntry = InvoiceRow & {
  stores: Pick<
    StoreRow,
    'id' | 'legal_name' | 'trade_name' | 'display_name' | 'city' | 'uf'
  > | null;
};

export type PurchaseItem = InvoiceItemRow & {
  products: Pick<ProductRow, 'id' | 'name' | 'base_unit' | 'base_quantity'> | null;
};

export type PurchaseDetail = InvoiceRow & {
  stores: StoreRow | null;
  invoice_items: PurchaseItem[];
};

export const purchaseKeys = {
  all: ['purchases'] as const,
  list: (householdId: string) => ['purchases', 'list', householdId] as const,
  detail: (id: string) => ['purchases', 'detail', id] as const,
  byAccessKey: (accessKey: string) => ['purchases', 'by-access-key', accessKey] as const,
};

/**
 * The household's purchase for an access key, when the receipt was already imported. Row Level Security
 * scopes the lookup to the caller's household, so another family's import is only detected on save
 * (`INVOICE_ALREADY_IMPORTED`).
 */
export function useExistingPurchase(accessKey: string | null) {
  return useQuery({
    queryKey: purchaseKeys.byAccessKey(accessKey ?? ''),
    enabled: accessKey !== null,
    queryFn: async (): Promise<Pick<InvoiceRow, 'id'> | null> => {
      const { data, error } = await requireSupabase()
        .from('invoices')
        .select('id')
        .eq('access_key', accessKey!)
        .maybeSingle();
      if (error) throw fromPostgrestError(error);
      return data;
    },
  });
}

export function usePurchases(householdId: string | null, limit = 50) {
  return useQuery({
    queryKey: [...purchaseKeys.list(householdId ?? ''), limit],
    enabled: householdId !== null,
    queryFn: async (): Promise<PurchaseListEntry[]> => {
      const { data, error } = await requireSupabase()
        .from('invoices')
        .select('*, stores(id, legal_name, trade_name, display_name, city, uf)')
        .eq('household_id', householdId!)
        .order('issued_at', { ascending: false })
        .limit(limit)
        .overrideTypes<PurchaseListEntry[], { merge: false }>();
      if (error) throw fromPostgrestError(error);
      return data;
    },
  });
}

export function usePurchase(id: string | null) {
  return useQuery({
    queryKey: purchaseKeys.detail(id ?? ''),
    enabled: id !== null,
    queryFn: async (): Promise<PurchaseDetail> => {
      const { data, error } = await requireSupabase()
        .from('invoices')
        .select('*, stores(*), invoice_items(*, products(id, name, base_unit, base_quantity))')
        .eq('id', id!)
        .order('line_number', { referencedTable: 'invoice_items', ascending: true })
        .single()
        .overrideTypes<PurchaseDetail, { merge: false }>();
      if (error) throw fromPostgrestError(error);
      return data;
    },
  });
}

export interface ImportReceiptInput {
  householdId: string;
  receipt: Receipt;
  qrCode: NfceQrCode;
  /** Raw page captured from the UF portal; stored redacted next to the purchase. */
  documentHtml: string | null;
  source: InvoiceSource;
  /** FAMILY (default) is seen by the household; PERSONAL only by the person importing. */
  visibility?: Visibility;
}

/** Payload accepted by the import_invoice database function (see supabase/migrations). */
export function buildImportPayload(
  input: Omit<ImportReceiptInput, 'documentHtml'>,
  documentPath: string | null
): Json {
  const { receipt, qrCode, householdId, source } = input;
  return {
    household_id: householdId,
    access_key: receipt.accessKey.value,
    source,
    visibility: input.visibility ?? 'FAMILY',
    environment: qrCode.environment,
    issued_at: receipt.issuedAt,
    store: {
      cnpj: receipt.store.cnpj,
      legal_name: receipt.store.legalName,
      trade_name: receipt.store.tradeName,
      street: receipt.store.street,
      number: receipt.store.number,
      neighborhood: receipt.store.neighborhood,
      city: receipt.store.city,
      uf: receipt.store.uf,
    },
    items_total: receipt.itemsTotal,
    discount_amount: receipt.discountAmount,
    other_amount: receipt.otherAmount,
    total_amount: receipt.totalAmount,
    items: receipt.items.map((item) => ({
      line_number: item.lineNumber,
      store_code: item.storeCode,
      description: item.description,
      gtin: item.gtin,
      quantity: item.quantity,
      unit: item.unit,
      total_amount: item.totalAmount,
      unit_price: item.unitPrice,
    })),
    document_path: documentPath,
  };
}

export function documentPathFor(
  householdId: string,
  accessKey: string,
  extension: 'html' | 'xml'
): string {
  return `${householdId}/${accessKey}.${extension}`;
}

export function useImportReceipt() {
  const queryClient = useQueryClient();
  const { user } = useAuthSession();
  return useMutation({
    mutationFn: async (input: ImportReceiptInput): Promise<ImportInvoiceResult> => {
      if (!user)
        throw new AppError('UNAUTHENTICATED', 'Sua sessão expirou. Entre de novo para continuar.');
      const client = requireSupabase();

      let documentPath: string | null = null;
      if (input.documentHtml) {
        documentPath = documentPathFor(input.householdId, input.receipt.accessKey.value, 'html');
        const { error: uploadError } = await client.storage
          .from('fiscal-documents')
          .upload(documentPath, redactPersonalData(input.documentHtml), {
            contentType: 'text/html',
            upsert: true,
          });
        if (uploadError) {
          // The purchase is more important than its source document; keep going without it.
          documentPath = null;
        }
      }

      const { data, error } = await client.rpc('import_invoice', {
        p: buildImportPayload(input, documentPath),
      });
      if (error) throw fromPostgrestError(error);
      return data as unknown as ImportInvoiceResult;
    },
    onSuccess: (_result, input) => {
      // A receipt adds prices, so every screen that ranks or prices stores must refetch: home store list
      // and list comparisons included (the tabs stay mounted and would otherwise keep stale data).
      queryClient.invalidateQueries({ queryKey: purchaseKeys.all });
      queryClient.invalidateQueries({ queryKey: householdKeys.summary(input.householdId) });
      queryClient.invalidateQueries({ queryKey: ['products'] });
      queryClient.invalidateQueries({ queryKey: storeKeys.all });
      queryClient.invalidateQueries({ queryKey: listKeys.all });
    },
  });
}

export function useDeletePurchase() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (invoice: Pick<InvoiceRow, 'id' | 'document_path'>) => {
      const client = requireSupabase();
      const { error } = await client.from('invoices').delete().eq('id', invoice.id);
      if (error) throw fromPostgrestError(error);
      if (invoice.document_path) {
        await client.storage.from('fiscal-documents').remove([invoice.document_path]);
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: purchaseKeys.all });
      queryClient.invalidateQueries({ queryKey: householdKeys.all });
      queryClient.invalidateQueries({ queryKey: storeKeys.all });
    },
  });
}
