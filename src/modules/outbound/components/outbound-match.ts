import { EMPTY_TEXT } from "@/shared/constants/display";
import type { InboundScanEntry } from "@/modules/inbound/types";
import type { OutboundItemMatchRecord } from "@/modules/outbound/services/alignedOutboundService";

export const codeOf = (match: OutboundItemMatchRecord): string =>
  match.serialNumber || match.itemCode || match.itemId || EMPTY_TEXT;

/** Mã quét của phiếu xuất ở dạng bảng lịch sử dùng chung với phiếu nhập đọc được. */
export const historyEntryOf = (
  match: OutboundItemMatchRecord,
  sku: string,
): InboundScanEntry => ({
  id: match.id,
  lineId: match.lineId,
  itemCode: codeOf(match),
  containerCode: match.cartonCode ?? undefined,
  sku,
  skuName: "",
  quantity: match.quantity,
  scanSource: "",
  status: match.status === "REMOVED" ? "REMOVED" : "ACTIVE",
});
