export type InboundMisaState =
  | "MISSING"
  | "READY"
  | "SENT"
  | "CREATED"
  | "DIFF"
  | "ERROR"
  | "IMPORT"
  /** Phiếu đã hủy hoặc đảo hết: đề nghị trên MISA đã xóa. */
  | "REMOVED";

/** Trạng thái MISA ở danh sách phiếu nhập (chỉ người có quyền giá). */
export type InboundMisaListState =
  | Exclude<InboundMisaState, "MISSING" | "READY">
  | "DRAFT";

export type InboundMisaAction =
  | "SAVE_DRAFT"
  | "SAVE_AND_SCAN"
  | "EDIT_HEADER"
  | "SAVE_AND_RESUBMIT"
  | "MARK_DIFF_RESOLVED"
  | "RETRY_SYNC"
  | "REVERSE";

export type InboundMisaPriceSource = "FIXED" | "LAST" | "SALE" | "MANUAL";

export interface InboundMisaHeader {
  supplierId?: string;
  /** Mã đối tượng MISA khi đã liên kết, nếu chưa thì mã WMS. */
  supplierCode?: string;
  /** Kèm mã ở đầu ("MÃ · Tên") khi đã liên kết MISA. */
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
  priceOptions?: { fixed?: number; last?: number; sale?: number };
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

/** Một dữ liệu còn thiếu để gửi MISA (câu tiếng Việt do BE dựng). */
export interface InboundMisaMissing {
  code: string;
  message: string;
  /** Số dòng trên phiếu và mã hàng bị thiếu (chỉ có với lỗi thuộc dòng hàng). */
  line_nos?: number[];
  skus?: string[];
}

export interface InboundMisaStock {
  code: string;
  name: string;
}

export interface InboundMisaDiff {
  wmsQuantity: number;
  misaQuantity: number;
  /** REVERSAL: phiếu đã đảo sau khi MISA sinh chứng từ → lập "Trả lại hàng mua". */
  reason: "RECEIPT" | "REVERSAL";
}

export interface InboundMisaAccounting {
  state: InboundMisaState;
  availableActions: InboundMisaAction[];
  connection?: { id: string; name: string };
  header: InboundMisaHeader;
  lines: InboundMisaLine[];
  events: InboundMisaEvent[];
  missing?: InboundMisaMissing[];
  stockOptions?: InboundMisaStock[];
  diff?: InboundMisaDiff;
  retry?: InboundMisaRetry;
  sentAt?: string;
  voucherCreatedAt?: string;
}
