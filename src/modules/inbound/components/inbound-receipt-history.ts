import { EMPTY_TEXT } from "@/shared/constants/display";
import { parseDateTime } from "@/shared/utils/date-time";
import type {
  InboundDetail,
  InboundOperationEvent,
  InboundScanEntry,
} from "../types";

export const inboundTime = (value?: string) =>
  value ? parseDateTime(value).format("DD/MM/YYYY HH:mm") : EMPTY_TEXT;

export function inboundHistory(
  detail: InboundDetail,
  entries: InboundScanEntry[],
): InboundOperationEvent[] {
  if (detail.operationHistory !== undefined) return detail.operationHistory;
  // Compatibility with older servers: use only saved event times, never updatedAt.
  const events: InboundOperationEvent[] = (detail.statusHistory ?? []).map(
    (event) => ({
      id: event.id,
      action:
        event.toStatus === "POSTED"
          ? "POST"
          : event.toStatus === "CANCELLED"
            ? "CANCEL"
            : event.toStatus === "DRAFT"
              ? "CREATE"
              : "SCAN_START",
      occurredAt: event.changedAt || undefined,
      actorName:
        event.changedBy ||
        (event.toStatus === "POSTED"
          ? detail.document.postedBy
          : event.toStatus === "CANCELLED"
            ? detail.document.cancelledBy
            : event.toStatus === "DRAFT"
              ? detail.document.createdBy
              : "") ||
        "",
      note: event.note,
    }),
  );
  if (
    !events.some((event) => event.action === "CREATE") &&
    detail.document.createdAt
  )
    events.push({
      id: "created",
      action: "CREATE",
      occurredAt: detail.document.createdAt,
      actorName: detail.document.createdBy,
      note: "",
    });
  entries.forEach((entry) => {
    if (entry.capturedAt)
      events.push({
        id: `scan-${entry.id}`,
        action: "SCAN",
        occurredAt: entry.capturedAt,
        actorName: "",
        note: [
          entry.itemCode || entry.candidateItemUnique || entry.containerCode,
          entry.sku,
        ]
          .filter(Boolean)
          .join(" · "),
      });
  });
  return events.sort(
    (a, b) =>
      (a.occurredAt ? Date.parse(a.occurredAt) : 0) -
      (b.occurredAt ? Date.parse(b.occurredAt) : 0),
  );
}

/** Một mục trên dòng thời gian; các lượt quét (hoặc gỡ) liền nhau nằm chung một mục. */
export interface InboundHistoryStep {
  id: string;
  action: string;
  events: InboundOperationEvent[];
}

const isScanAction = (action: string) =>
  action === "SCAN" || action === "REMOVE";

export function groupInboundHistory(
  events: InboundOperationEvent[],
): InboundHistoryStep[] {
  const steps: InboundHistoryStep[] = [];
  for (const event of events) {
    const last = steps.at(-1);
    if (last && isScanAction(event.action) && last.action === event.action) {
      last.events.push(event);
      continue;
    }
    const step = { id: event.id, action: event.action, events: [event] };
    // Lượt quét đầu tiên mới làm phiếu chuyển sang "Đang quét", nên BE ghi mốc
    // bắt đầu ngay sau lượt đó. Đưa mốc lên trước để không xé lẻ nhóm quét.
    if (event.action === "SCAN_START" && last?.action === "SCAN")
      steps.splice(-1, 0, step);
    else steps.push(step);
  }
  return steps;
}

export interface InboundScanRow {
  id: string;
  occurredAt?: string;
  actorName: string;
  sku: string;
  unitCode: string;
  cartonCode: string;
  quantity: number;
}

/** Ghép lượt quét trong lịch sử với mã đã quét; BE chỉ gửi "SKU · SL n" ở ghi chú. */
export function inboundScanRows(
  events: InboundOperationEvent[],
  entries: ReadonlyMap<string, InboundScanEntry>,
): InboundScanRow[] {
  return events.map((event) => {
    const entry = entries.get(event.id.replace(/^(scan|remove)-/, ""));
    const note = /^(.*?)\s*·\s*SL (\d+)$/.exec(event.note);
    return {
      id: event.id,
      occurredAt: event.occurredAt,
      actorName: event.actorName,
      sku: entry?.sku || note?.[1] || "",
      unitCode:
        entry?.itemCode ||
        entry?.candidateItemUnique ||
        entry?.serialNumber ||
        entry?.candidateSerialNumber ||
        "",
      cartonCode: entry?.containerCode ?? "",
      quantity: entry?.quantity ?? (note ? Number(note[2]) : 1),
    };
  });
}

/** Tổng số lượng theo mã hàng, giữ thứ tự quét. */
export function inboundScanTotals(
  rows: InboundScanRow[],
): Array<{ sku: string; quantity: number }> {
  const totals = new Map<string, number>();
  for (const row of rows)
    totals.set(row.sku, (totals.get(row.sku) ?? 0) + row.quantity);
  return [...totals].map(([sku, quantity]) => ({ sku, quantity }));
}
