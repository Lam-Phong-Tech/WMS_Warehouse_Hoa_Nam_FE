import type { MessageKey } from "@/shared/i18n/messages";
import type { TranslateFn } from "@/shared/i18n/useT";
import type { NotificationItem } from "@/modules/notifications/types/notification.types";
import { notificationStateLabel } from "@/modules/notifications/utils/notification-text";

/**
 * Việc người nhận phải làm gì đó thì mới xong. Phiếu bị hủy cũng là "warning"
 * nhưng chỉ để biết, nên phải liệt kê theo loại chứ không dựa vào mức độ.
 */
const ACTION_EVENTS = new Set([
  "inbound.sku_info_pending",
  "inbound.misa_attention",
  "sales.misa_attention",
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

/** Trạng thái đi kèm số phiếu ở dòng thứ hai của bảng thông báo. */
const EVENT_STATUS: Readonly<Record<string, MessageKey>> = {
  "inbound.created": "topbar.notificationStatusDraft",
  "inbound.scan_started": "topbar.notificationStatusScanning",
  "inbound.completed": "topbar.notificationStatusReceived",
  "inbound.cancelled": "topbar.notificationStatusCancelled",
  "inbound.sku_info_pending": "topbar.notificationStatusSkuPending",
  "outbound.created": "topbar.notificationStatusDraft",
  "outbound.scan_started": "topbar.notificationStatusScanning",
  "outbound.posted": "topbar.notificationStatusIssued",
  "outbound.cancelled": "topbar.notificationStatusCancelled",
  "reversal.created": "topbar.notificationStatusAwaitingGoods",
  "reversal.posted": "topbar.notificationStatusPosted",
  "reversal.cancelled": "topbar.notificationStatusCancelled",
  "warranty.case_created": "topbar.notificationStatusWarrantyReceived",
  "stock.shortage_detected": "topbar.notificationStatusShortage",
  "role.permissions_changed": "topbar.notificationStatusRoleChanged",
};
const CODE_FIELDS = ["doc_no", "case_code", "product_code", "role_code"];

/**
 * "NK00008 • Nháp" cho sự kiện hệ thống có số phiếu trong payload. Trả về null
 * khi không rút gọn được; nơi gọi hiện nguyên câu của thông báo.
 */
export function notificationSummary(
  item: NotificationItem,
  t: TranslateFn,
): { code?: string; status: string } | null {
  if (!item.payload || item.content_access === "DENIED") return null;
  if (item.event_key === "warranty.status_changed") {
    const { from_status: from, to_status: to } = item.payload;
    return typeof from === "string" && typeof to === "string"
      ? {
          status: `${notificationStateLabel(from, t)} → ${notificationStateLabel(to, t)}`,
        }
      : null;
  }
  const status = Object.hasOwn(EVENT_STATUS, item.event_key)
    ? EVENT_STATUS[item.event_key]
    : undefined;
  if (!status) return null;
  for (const field of CODE_FIELDS) {
    const code = item.payload[field];
    if (typeof code === "string" && code.trim())
      return { code: code.trim(), status: t(status) };
  }
  return null;
}
