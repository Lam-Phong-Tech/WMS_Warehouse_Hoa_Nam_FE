import { EMPTY_TEXT } from "@/shared/constants/display";
import type { TranslateFn } from "@/shared/i18n/useT";
import type { InboundMisaPriceSource } from "@/modules/inbound/types";

export interface InboundLineView {
  key: string;
  sku: string;
  skuName: string;
  unit: string;
  qty: number;
  scanned: number;
  debitAccount: string;
  creditAccount: string;
  priceSource: InboundMisaPriceSource | "";
  unitPrice: number | null;
}

export function lineViewAmount(line: InboundLineView): number | null {
  return line.unitPrice === null ? null : Math.round(line.qty * line.unitPrice);
}

export function misaPriceSourceLabel(
  source: InboundMisaPriceSource | "",
  t: TranslateFn,
): string {
  switch (source) {
    case "FIXED":
      return t("inbound.misa.table.priceSourceFixed");
    case "LAST":
      return t("inbound.misa.table.priceSourceLast");
    case "SALE":
      return t("inbound.misa.table.priceSourceSale");
    case "MANUAL":
      return t("inbound.misa.table.priceSourceManual");
    default:
      return EMPTY_TEXT;
  }
}
