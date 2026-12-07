import type { AccessKey } from './access-key';

/** One line of a receipt, as read from the document. */
export interface ReceiptItem {
  lineNumber: number;
  storeCode: string | null;
  description: string;
  gtin: string | null;
  quantity: number;
  unit: string;
  totalAmount: number;
  /** Unit price printed on the document; null when only the line total is available. */
  unitPrice: number | null;
}

export interface ReceiptStore {
  cnpj: string;
  legalName: string | null;
  tradeName: string | null;
  street: string | null;
  number: string | null;
  neighborhood: string | null;
  city: string | null;
  uf: string | null;
  /** Address text as printed, for display and manual review. */
  rawAddress: string | null;
}

/** Structured content of an NFC-e, independent of whether it came from HTML or XML. */
export interface Receipt {
  accessKey: AccessKey;
  store: ReceiptStore;
  /** ISO-8601 with offset, or null when the document does not show the emission date. */
  issuedAt: string | null;
  items: ReceiptItem[];
  itemsTotal: number;
  discountAmount: number;
  otherAmount: number;
  totalAmount: number;
  /** The document identified the buyer (CPF/CNPJ); such data is redacted before storage. */
  consumerIdentified: boolean;
  warnings: string[];
}
