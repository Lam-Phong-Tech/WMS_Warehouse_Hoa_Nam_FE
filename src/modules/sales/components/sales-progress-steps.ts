import type { SalesEvent } from "@/modules/sales/services/sales-invoice.service";
import { parseDateTime } from "@/shared/utils/format-date";

export type SalesStepKey =
  "create" | "misa" | "scan" | "post" | "voucher" | "cancel";
export type SalesStepState = "done" | "now" | "wait" | "warn" | "error";

/**
 * Nhật ký không ghi bước, nên nhận ra bước theo câu do BE viết (`SalesInvoiceService::event`).
 * Xét từ trên xuống; lý do người dùng gõ nằm cuối câu nên chỉ so phần đầu câu.
 */
const STEP_OF: [RegExp, SalesStepKey][] = [
  [
    /^(Hủy chứng từ|Đã xóa đề nghị trên MISA( \(chứng từ đã hủy\))?$)/,
    "cancel",
  ],
  [/^(MISA đã sinh|Lệch với chứng từ MISA|Đã xử lý lệch)/, "voucher"],
  [/^(Kho xác nhận xuất|Đảo xuất kho)/, "post"],
  [/^Tạo phiếu xuất/, "scan"],
  [
    /^(MISA nhận|Gửi MISA|Gửi lại MISA|Lần gửi MISA|Cập nhật MISA|Đã cập nhật đề nghị|Đã xóa đề nghị|Chưa hủy được|Hàng đã nhập lại hết)/,
    "misa",
  ],
];
const ERROR_LOG =
  /^(Gửi (lại )?MISA không thành công|Cập nhật MISA lỗi|Chưa hủy được)/;
const WARN_LOG =
  /^(Cập nhật MISA lần|Lần gửi MISA trước|Lệch với|Kho xác nhận xuất phiếu \S+, xuất thiếu)/;

export const logTone = (message: string): "error" | "warn" | undefined =>
  ERROR_LOG.test(message)
    ? "error"
    : WARN_LOG.test(message)
      ? "warn"
      : undefined;

/** Chia nhật ký (mới nhất trước) về từng bước, trong mỗi bước việc cũ nằm trên. */
export function logsByStep(
  events: SalesEvent[],
  shown: ReadonlySet<SalesStepKey>,
): Map<SalesStepKey, SalesEvent[]> {
  const out = new Map<SalesStepKey, SalesEvent[]>();
  for (const event of [...events].reverse()) {
    const step =
      STEP_OF.find(([pattern]) => pattern.test(event.message))?.[1] ?? "create";
    // Bước không còn hiện (ví dụ đã bỏ "Kiêm phiếu xuất") thì dòng vẫn phải thấy được.
    const key = shown.has(step) ? step : "create";
    out.set(key, [...(out.get(key) ?? []), event]);
  }
  return out;
}

/**
 * Giờ của bước đã nằm trong nhật ký của bước đó (BE ghi hai mốc cách nhau dưới một phút).
 * `posted_at` của kho là giờ Việt Nam không kèm múi giờ nên phải qua `parseDateTime`.
 */
export const timeInLogs = (time: string, logs: SalesEvent[]): boolean =>
  logs.some(
    (log) =>
      Math.abs(parseDateTime(log.occurred_at).diff(parseDateTime(time))) <
      60_000,
  );
