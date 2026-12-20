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

export function isMisaEditable(
  state: InboundMisaState,
  editing: boolean,
): boolean {
  return (
    state === "MISSING" || state === "ERROR" || (state === "SENT" && editing)
  );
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

export function misaHistoryDefaultOpen(state: InboundMisaState): boolean {
  return state === "ERROR";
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
