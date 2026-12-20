export type InboundMisaState =
  "MISSING" | "READY" | "SENT" | "CREATED" | "DIFF" | "ERROR" | "IMPORT";

export type InboundMisaAction =
  | "SAVE_DRAFT"
  | "SAVE_AND_SCAN"
  | "EDIT_HEADER"
  | "SAVE_AND_RESUBMIT"
  | "MARK_DIFF_RESOLVED"
  | "RETRY_SYNC"
  | "REVERSE";

export type InboundMisaPriceSource = "FIXED" | "LAST" | "MANUAL";

export interface InboundMisaHeader {
  supplierId?: string;
  supplierName: string;
  warehouseCode?: string;
  warehouseName: string;
  voucherDate?: string;
  accountingDate?: string;
  voucherNo?: string;
  description?: string;
  debitAccount?: string;
  creditAccount?: string;
  vatAccount?: string;
  purchaseGroupLabel?: string;
}

export interface InboundMisaLine {
  lineId: string;
  sku: string;
  skuName: string;
  lotNo?: string;
  warehouseId?: string;
  warehouseName?: string;
  debitAccount?: string;
  creditAccount?: string;
  qty: number;
  unit?: string;
  priceSource?: InboundMisaPriceSource;
  priceOptions?: { fixed?: number; last?: number };
  unitPrice?: number | null;
  amount?: number | null;
  priceError?: "MISSING_PURCHASE_PRICE";
}

export interface InboundMisaEvent {
  id: string;
  occurredAt: string;
  message: string;
  actorName?: string;
}

export interface InboundMisaRetry {
  attempts: number;
  maxAttempts: number;
  lastAttemptAt?: string;
  misaMessage?: string;
}

export interface InboundMisaAccounting {
  state: InboundMisaState;
  availableActions: InboundMisaAction[];
  connection?: { id: string; name: string };
  header: InboundMisaHeader;
  lines: InboundMisaLine[];
  events: InboundMisaEvent[];
  retry?: InboundMisaRetry;
  sentAt?: string;
  voucherCreatedAt?: string;
}
