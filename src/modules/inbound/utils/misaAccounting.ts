import type {
  InboundMisaAccounting,
  InboundMisaAction,
  InboundMisaHeader,
  InboundMisaLine,
  InboundMisaPriceSource,
  InboundMisaState,
} from "@/modules/inbound/types";

export interface InboundMisaLineDraft {
  priceSource: InboundMisaPriceSource | "";
  unitPrice: number | null;
  warehouseId?: string;
  warehouseName?: string;
  debitAccount?: string;
  creditAccount?: string;
}

export interface InboundMisaDraft {
  header: InboundMisaHeader;
  lines: Record<string, InboundMisaLineDraft>;
}

export interface InboundMisaDraftOverride {
  header?: Partial<InboundMisaHeader>;
  lines?: Record<string, Partial<InboundMisaLineDraft>>;
}

export type InboundMisaBannerTone = "warning" | "info" | "success" | "error";

export interface InboundMisaFooterAction {
  action: InboundMisaAction;
  disabled: boolean;
}

/** Phần kế toán còn sửa được: MISA chưa sinh chứng từ. */
export function isMisaEditable(state: InboundMisaState): boolean {
  return ["MISSING", "READY", "ERROR", "SENT"].includes(state);
}

export function misaBannerTone(state: InboundMisaState): InboundMisaBannerTone {
  switch (state) {
    case "MISSING":
      return "warning";
    case "CREATED":
      return "success";
    case "DIFF":
    case "ERROR":
      return "error";
    default:
      return "info";
  }
}

export function createMisaDraft(
  accounting: InboundMisaAccounting,
): InboundMisaDraft {
  const lines: Record<string, InboundMisaLineDraft> = {};
  for (const line of accounting.lines) {
    lines[line.lineId] = {
      priceSource: line.priceSource ?? "",
      unitPrice: line.unitPrice ?? null,
    };
  }
  return {
    header: { ...accounting.header },
    lines,
  };
}

export function resolveMisaDraft(
  accounting: InboundMisaAccounting,
  override: InboundMisaDraftOverride | null,
): InboundMisaDraft {
  const base = createMisaDraft(accounting);
  if (!override) return base;
  const header: InboundMisaHeader = { ...base.header };
  for (const key of Object.keys(override.header ?? {}) as Array<
    keyof InboundMisaHeader
  >) {
    const value = override.header?.[key];
    if (value !== undefined) {
      (header as unknown as Record<string, unknown>)[key] = value;
    }
  }
  const lines: Record<string, InboundMisaLineDraft> = { ...base.lines };
  for (const [lineId, change] of Object.entries(override.lines ?? {})) {
    const current = lines[lineId] ?? { priceSource: "", unitPrice: null };
    const next: InboundMisaLineDraft = { ...current };
    for (const key of Object.keys(change) as Array<
      keyof InboundMisaLineDraft
    >) {
      const value = change[key];
      if (value !== undefined) {
        (next as unknown as Record<string, unknown>)[key] = value;
      }
    }
    lines[lineId] = next;
  }
  return { header, lines };
}

function resolvedUnitPrice(
  line: InboundMisaLine,
  draft?: InboundMisaDraft,
): number | null {
  const draftPrice = draft?.lines[line.lineId]?.unitPrice;
  if (draftPrice !== undefined) return draftPrice;
  return line.unitPrice ?? null;
}

export function misaLinesTotal(
  accounting: InboundMisaAccounting,
  draft?: InboundMisaDraft,
): { total: number; missingPriceCount: number; allPriced: boolean } {
  let total = 0;
  let missingPriceCount = 0;
  for (const line of accounting.lines) {
    const unitPrice = resolvedUnitPrice(line, draft);
    if (unitPrice === null || !Number.isFinite(unitPrice)) {
      missingPriceCount += 1;
      continue;
    }
    total += line.qty * unitPrice;
  }
  return { total, missingPriceCount, allPriced: missingPriceCount === 0 };
}

function footerCandidates(
  state: InboundMisaState,
  editing: boolean,
): InboundMisaAction[] {
  switch (state) {
    case "MISSING":
    case "READY":
      return ["SAVE_DRAFT", "SAVE_AND_SCAN"];
    case "SENT":
      return editing ? ["SAVE_AND_RESUBMIT"] : [];
    case "DIFF":
      return ["MARK_DIFF_RESOLVED"];
    case "ERROR":
      return ["RETRY_SYNC"];
    default:
      return [];
  }
}

export function misaFooterActions(
  state: InboundMisaState,
  availableActions: readonly InboundMisaAction[],
  editing: boolean,
  allPriced: boolean,
): InboundMisaFooterAction[] {
  return footerCandidates(state, editing)
    .filter((action) => availableActions.includes(action))
    .map((action) => ({
      action,
      disabled: action === "SAVE_AND_SCAN" && !allPriced,
    }));
}

export interface InboundMisaAccountingPayload {
  send: boolean;
  header?: {
    doc_date?: string;
    posting_date?: string;
    journal_memo?: string | null;
    supplier_id?: string | null;
    stock_code?: string;
  };
  lines?: Array<{
    line_id: string;
    price_source: InboundMisaPriceSource;
    unit_price?: number | null;
    debit_account?: string;
    credit_account?: string;
  }>;
}

/** Chỉ gửi phần kế toán đã sửa so với dữ liệu BE trả. */
export function misaAccountingPayload(
  accounting: InboundMisaAccounting,
  draft: InboundMisaDraft,
  send: boolean,
): InboundMisaAccountingPayload {
  const before = accounting.header;
  const after = draft.header;
  const header: InboundMisaAccountingPayload["header"] = {};
  if (after.voucherDate && after.voucherDate !== before.voucherDate)
    header.doc_date = after.voucherDate;
  if (after.accountingDate && after.accountingDate !== before.accountingDate)
    header.posting_date = after.accountingDate;
  if ((after.description ?? "") !== (before.description ?? ""))
    header.journal_memo = after.description?.trim() || null;
  if ((after.supplierId ?? "") !== (before.supplierId ?? ""))
    header.supplier_id = after.supplierId || null;
  if (after.warehouseCode && after.warehouseCode !== before.warehouseCode)
    header.stock_code = after.warehouseCode;

  const lines = accounting.lines.flatMap((line) => {
    const next = draft.lines[line.lineId];
    if (!next?.priceSource) return [];
    const debit = next.debitAccount ?? line.debitAccount;
    const credit = next.creditAccount ?? line.creditAccount;
    const changed =
      next.priceSource !== line.priceSource ||
      (next.unitPrice ?? null) !== (line.unitPrice ?? null) ||
      debit !== line.debitAccount ||
      credit !== line.creditAccount;
    if (!changed) return [];
    return [
      {
        line_id: line.lineId,
        price_source: next.priceSource,
        ...(next.priceSource === "MANUAL"
          ? { unit_price: next.unitPrice }
          : {}),
        ...(debit !== line.debitAccount ? { debit_account: debit } : {}),
        ...(credit !== line.creditAccount ? { credit_account: credit } : {}),
      },
    ];
  });

  return {
    send,
    ...(Object.keys(header).length > 0 ? { header } : {}),
    ...(lines.length > 0 ? { lines } : {}),
  };
}

/** Tên nhà cung cấp không kèm mã; phiếu đã liên kết MISA trả "MÃ · Tên". */
export function supplierNameOf(
  header: Pick<InboundMisaHeader, "supplierCode" | "supplierName">,
): string {
  const prefix = `${header.supplierCode ?? ""} · `;
  return header.supplierCode && header.supplierName.startsWith(prefix)
    ? header.supplierName.slice(prefix.length)
    : header.supplierName;
}
