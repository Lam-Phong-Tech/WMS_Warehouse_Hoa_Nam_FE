import type {
  InboundMisaAccounting,
  InboundMisaAction,
  InboundMisaEvent,
  InboundMisaHeader,
  InboundMisaLine,
  InboundMisaPriceSource,
  InboundMisaRetry,
  InboundMisaState,
} from "@/modules/inbound/types";

const STATES: readonly InboundMisaState[] = [
  "MISSING",
  "READY",
  "SENT",
  "CREATED",
  "DIFF",
  "ERROR",
  "IMPORT",
  "REMOVED",
];

const ACTIONS: readonly InboundMisaAction[] = [
  "SAVE_DRAFT",
  "SAVE_AND_SCAN",
  "EDIT_HEADER",
  "SAVE_AND_RESUBMIT",
  "MARK_DIFF_RESOLVED",
  "RETRY_SYNC",
  "REVERSE",
];

const PRICE_SOURCES: readonly InboundMisaPriceSource[] = [
  "FIXED",
  "LAST",
  "SALE",
  "MANUAL",
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function str(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
}

function finite(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value)
    ? value
    : undefined;
}

function normalizeHeader(
  raw: unknown,
  priceVisible: boolean,
): InboundMisaHeader {
  const row = isRecord(raw) ? raw : {};
  const header: InboundMisaHeader = {
    supplierName: str(row.supplier_name) ?? "",
    warehouseName: str(row.warehouse_name) ?? "",
  };
  const supplierId = str(row.supplier_id);
  if (supplierId) header.supplierId = supplierId;
  const supplierCode = str(row.supplier_code);
  if (supplierCode) header.supplierCode = supplierCode;
  const warehouseCode = str(row.warehouse_code);
  if (warehouseCode) header.warehouseCode = warehouseCode;
  const voucherDate = str(row.voucher_date);
  if (voucherDate) header.voucherDate = voucherDate;
  const accountingDate = str(row.accounting_date);
  if (accountingDate) header.accountingDate = accountingDate;
  const voucherNo = str(row.voucher_no);
  if (voucherNo) header.voucherNo = voucherNo;
  const description = str(row.description);
  if (description) header.description = description;
  if (priceVisible) {
    const debitAccount = str(row.debit_account);
    if (debitAccount) header.debitAccount = debitAccount;
    const creditAccount = str(row.credit_account);
    if (creditAccount) header.creditAccount = creditAccount;
    const vatAccount = str(row.vat_account);
    if (vatAccount) header.vatAccount = vatAccount;
    const purchaseGroupLabel = str(row.purchase_group_label);
    if (purchaseGroupLabel) header.purchaseGroupLabel = purchaseGroupLabel;
  }
  return header;
}

function normalizePriceOptions(
  raw: unknown,
): { fixed?: number; last?: number; sale?: number } | undefined {
  if (!isRecord(raw)) return undefined;
  const options: { fixed?: number; last?: number; sale?: number } = {};
  const fixed = finite(raw.fixed);
  if (fixed !== undefined) options.fixed = fixed;
  const last = finite(raw.last);
  if (last !== undefined) options.last = last;
  const sale = finite(raw.sale);
  if (sale !== undefined) options.sale = sale;
  return Object.keys(options).length > 0 ? options : undefined;
}

function normalizeLine(
  raw: unknown,
  priceVisible: boolean,
): InboundMisaLine | undefined {
  if (!isRecord(raw)) return undefined;
  const lineId = str(raw.line_id);
  const qty = finite(raw.qty);
  if (!lineId || qty === undefined) return undefined;
  const line: InboundMisaLine = {
    lineId,
    sku: str(raw.sku) ?? "",
    skuName: str(raw.sku_name) ?? "",
    qty,
  };
  const lotNo = str(raw.lot_no);
  if (lotNo) line.lotNo = lotNo;
  const warehouseId = str(raw.warehouse_id);
  if (warehouseId) line.warehouseId = warehouseId;
  const warehouseName = str(raw.warehouse_name);
  if (warehouseName) line.warehouseName = warehouseName;
  const unit = str(raw.unit);
  if (unit) line.unit = unit;
  if (priceVisible) {
    const priceSource = PRICE_SOURCES.find(
      (source) => source === raw.price_source,
    );
    if (priceSource) line.priceSource = priceSource;
    const priceOptions = normalizePriceOptions(raw.price_options);
    if (priceOptions) line.priceOptions = priceOptions;
    const unitPrice = finite(raw.unit_price);
    if (unitPrice !== undefined) line.unitPrice = unitPrice;
    const amount = finite(raw.amount);
    if (amount !== undefined) line.amount = amount;
    const debitAccount = str(raw.debit_account);
    if (debitAccount) line.debitAccount = debitAccount;
    const creditAccount = str(raw.credit_account);
    if (creditAccount) line.creditAccount = creditAccount;
    if (raw.price_error === "MISSING_PURCHASE_PRICE") {
      line.priceError = "MISSING_PURCHASE_PRICE";
    }
  }
  return line;
}

function normalizeEvents(raw: unknown): InboundMisaEvent[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((entry): InboundMisaEvent[] => {
    if (!isRecord(entry)) return [];
    const id = str(entry.id);
    const occurredAt = str(entry.occurred_at);
    const message = str(entry.message);
    if (!id || !occurredAt || !message) return [];
    const event: InboundMisaEvent = { id, occurredAt, message };
    const actorName = str(entry.actor_name);
    if (actorName) event.actorName = actorName;
    return [event];
  });
}

function normalizeRetry(raw: unknown): InboundMisaRetry | undefined {
  if (!isRecord(raw)) return undefined;
  const attempts = finite(raw.attempts);
  const maxAttempts = finite(raw.max_attempts);
  if (attempts === undefined || maxAttempts === undefined) return undefined;
  const retry: InboundMisaRetry = { attempts, maxAttempts };
  const lastAttemptAt = str(raw.last_attempt_at);
  if (lastAttemptAt) retry.lastAttemptAt = lastAttemptAt;
  const misaMessage = str(raw.misa_message);
  if (misaMessage) retry.misaMessage = misaMessage;
  return retry;
}

/**
 * Chuẩn hóa payload `misa_accounting` BE trả về type nội bộ. Thiếu payload,
 * state lạ hoặc không phải object → `undefined` để UI ẩn hoàn toàn khối MISA
 * (không giả lập trạng thái). Khi người xem không có quyền giá thì xóa sạch
 * giá/tài khoản khỏi kết quả.
 */
export function normalizeMisaAccounting(
  raw: unknown,
  priceVisible: boolean,
): InboundMisaAccounting | undefined {
  if (!isRecord(raw)) return undefined;
  const state = STATES.find((candidate) => candidate === raw.state);
  if (!state) return undefined;

  const actions: unknown[] = Array.isArray(raw.available_actions)
    ? raw.available_actions
    : [];
  const availableActions = ACTIONS.filter((action) => actions.includes(action));
  const accounting: InboundMisaAccounting = {
    state,
    availableActions,
    header: normalizeHeader(raw.header, priceVisible),
    lines: Array.isArray(raw.lines)
      ? raw.lines.flatMap((entry): InboundMisaLine[] => {
          const line = normalizeLine(entry, priceVisible);
          return line ? [line] : [];
        })
      : [],
    events: normalizeEvents(raw.events),
  };

  if (isRecord(raw.connection)) {
    const id = str(raw.connection.id);
    const name = str(raw.connection.name);
    if (id || name) accounting.connection = { id: id ?? "", name: name ?? "" };
  }
  if (Array.isArray(raw.missing)) {
    const missing = raw.missing.flatMap((entry) => {
      const message = isRecord(entry) ? str(entry.message) : undefined;
      return isRecord(entry) && message
        ? [{ code: str(entry.code) ?? "", message }]
        : [];
    });
    if (missing.length > 0) accounting.missing = missing;
  }
  if (Array.isArray(raw.stock_options)) {
    accounting.stockOptions = raw.stock_options.flatMap((entry) => {
      const code = isRecord(entry) ? str(entry.code) : undefined;
      return isRecord(entry) && code
        ? [{ code, name: str(entry.name) ?? code }]
        : [];
    });
  }
  if (isRecord(raw.diff)) {
    accounting.diff = {
      wmsQuantity: finite(raw.diff.wms_quantity) ?? 0,
      misaQuantity: finite(raw.diff.misa_quantity) ?? 0,
      reason: raw.diff.reason === "REVERSAL" ? "REVERSAL" : "RECEIPT",
    };
  }
  const retry = normalizeRetry(raw.retry);
  if (retry) accounting.retry = retry;
  const sentAt = str(raw.sent_at);
  if (sentAt) accounting.sentAt = sentAt;
  const voucherCreatedAt = str(raw.voucher_created_at);
  if (voucherCreatedAt) accounting.voucherCreatedAt = voucherCreatedAt;
  return accounting;
}
