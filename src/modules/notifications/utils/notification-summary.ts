import type { MessageKey } from "@/shared/i18n/messages";
import type { TranslateFn } from "@/shared/i18n/useT";
import type { NotificationItem } from "@/modules/notifications/types/notification.types";
import { NOTIFICATION_CODE_LABELS } from "@/modules/notifications/constants/notification.constants";
import { notificationStateLabel } from "@/modules/notifications/utils/notification-text";

/**
 * Việc người nhận phải làm gì đó thì mới xong. Phiếu bị hủy cũng là "warning"
 * nhưng chỉ để biết, nên phải liệt kê theo loại chứ không dựa vào mức độ.
 */
const ACTION_EVENTS = new Set([
  "inbound.sku_info_pending",
  "inbound.misa_attention",
  "sales.misa_attention",
  "outbound.misa_attention",
  "stock.shortage_detected",
  "security.alert_raised",
]);

export function needsAction(item: NotificationItem): boolean {
  return (
    !item.read_at &&
    item.severity !== "info" &&
    item.content_access !== "DENIED" &&
    ACTION_EVENTS.has(item.event_key)
  );
}

export type NotificationStatusTone =
  "neutral" | "info" | "success" | "warning" | "danger";
export interface NotificationStatus {
  label: string;
  tone: NotificationStatusTone;
}

const EVENT_STATUS: Readonly<
  Record<string, readonly [MessageKey, NotificationStatusTone]>
> = {
  "inbound.created": ["topbar.notificationStatusDraft", "neutral"],
  "inbound.scan_started": ["topbar.notificationStatusScanning", "info"],
  "inbound.completed": ["topbar.notificationStatusReceived", "success"],
  "inbound.cancelled": ["topbar.notificationStatusCancelled", "danger"],
  "inbound.sku_info_pending": [
    "topbar.notificationStatusSkuPending",
    "warning",
  ],
  "inbound.misa_attention": ["topbar.notificationStatusMisa", "warning"],
  "outbound.created": ["topbar.notificationStatusDraft", "neutral"],
  "outbound.scan_started": ["topbar.notificationStatusScanning", "info"],
  "outbound.posted": ["topbar.notificationStatusIssued", "success"],
  "outbound.cancelled": ["topbar.notificationStatusCancelled", "danger"],
  "sales.misa_attention": ["topbar.notificationStatusMisa", "warning"],
  "outbound.misa_attention": ["topbar.notificationStatusMisa", "warning"],
  "reversal.created": ["topbar.notificationStatusAwaitingGoods", "neutral"],
  "reversal.posted": ["topbar.notificationStatusPosted", "success"],
  "reversal.cancelled": ["topbar.notificationStatusCancelled", "danger"],
  "warranty.case_created": [
    "topbar.notificationStatusWarrantyReceived",
    "neutral",
  ],
  "stock.shortage_detected": ["topbar.notificationStatusShortage", "warning"],
  "role.permissions_changed": [
    "topbar.notificationStatusRoleChanged",
    "neutral",
  ],
};
/** Số phiếu / mã đối tượng của thông báo kèm nhãn của nó, nếu payload có gửi. */
export function notificationCodeEntry(
  item: NotificationItem,
): { label: MessageKey; code: string } | null {
  if (!item.payload || item.content_access === "DENIED") return null;
  for (const [field, label] of Object.entries(NOTIFICATION_CODE_LABELS)) {
    const code = item.payload[field];
    if (typeof code === "string" && code.trim())
      return { label, code: code.trim() };
  }
  return null;
}
export function notificationCode(item: NotificationItem): string | null {
  return notificationCodeEntry(item)?.code ?? null;
}

/** Trạng thái của phiếu tại thời điểm phát thông báo. */
export function notificationStatus(
  item: NotificationItem,
  t: TranslateFn,
): NotificationStatus | null {
  if (item.content_access === "DENIED") return null;
  if (item.event_key === "warranty.status_changed") {
    const to = item.payload?.to_status;
    if (typeof to !== "string" || !to) return null;
    return {
      label: notificationStateLabel(to, t),
      tone:
        to === "COMPLETED" ? "success" : to === "CANCELLED" ? "danger" : "info",
    };
  }
  if (!Object.hasOwn(EVENT_STATUS, item.event_key)) return null;
  const [key, tone] = EVENT_STATUS[item.event_key];
  return { label: t(key), tone };
}

/** Nội dung nói rõ hơn mã + trạng thái (lý do MISA từ chối, việc cần làm). */
export function needsSentence(
  item: NotificationItem,
  status: NotificationStatus | null,
): boolean {
  return !status || item.event_key.endsWith(".misa_attention");
}

/**
 * "NK00008 • Nháp" cho sự kiện hệ thống có số phiếu trong payload. Trả về null
 * khi không rút gọn được; nơi gọi hiện nguyên câu của thông báo.
 */
export function notificationSummary(
  item: NotificationItem,
  t: TranslateFn,
): { code?: string; status: string } | null {
  const status = notificationStatus(item, t);
  if (!status || needsSentence(item, status)) return null;
  const code = notificationCode(item) ?? undefined;
  if (item.event_key === "warranty.status_changed") {
    const from = item.payload?.from_status;
    return typeof from === "string"
      ? {
          code,
          status: `${notificationStateLabel(from, t)} → ${status.label}`,
        }
      : null;
  }
  return code ? { code, status: status.label } : null;
}
