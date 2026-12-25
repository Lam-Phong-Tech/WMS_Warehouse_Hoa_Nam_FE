import type { NotificationItem } from "@/modules/notifications/types/notification.types";
import type { MessageKey } from "@/shared/i18n/messages";

/**
 * Map màu Tag theo severity — dùng chung giữa NotificationBell (dropdown header)
 * và NotificationsPage (trang "Xem tất cả") để tránh định nghĩa trùng lặp.
 * Nhãn hiển thị tiếng Việt tương ứng nằm ở NOTIFICATION_SEVERITY_LABELS
 * (src/shared/constants/business-labels.ts).
 */
export const NOTIFICATION_SEVERITY_COLOR: Record<
  NotificationItem["severity"],
  string
> = {
  info: "blue",
  warning: "gold",
  critical: "red",
};

/** Phần nghiệp vụ của thông báo, theo tiền tố `event_key`; BE gộp cả kho, bán hàng, bảo hành vào một `source_module`. */
export const NOTIFICATION_AREA_LABELS: Record<string, MessageKey> = {
  inbound: "notifications.area.inbound",
  outbound: "notifications.area.outbound",
  sales: "notifications.area.sales",
  reversal: "notifications.area.reversal",
  warranty: "notifications.area.warranty",
  sku: "notifications.area.catalog",
  catalog: "notifications.area.catalog",
};

/** Khoá i18n cho `source_module`, dùng khi `event_key` không thuộc phần nào ở trên. */
export const NOTIFICATION_SOURCE_MODULE_LABELS: Record<string, MessageKey> = {
  warehouse: "notifications.source.warehouse",
  auth: "notifications.source.auth",
  notification: "notifications.source.notification",
};

/** Nhãn của số phiếu / mã đối tượng, theo trường trong payload. */
export const NOTIFICATION_CODE_LABELS: Record<string, MessageKey> = {
  doc_no: "notifications.payload.docNo",
  invoice_no: "notifications.payload.invoiceNo",
  case_code: "notifications.payload.caseCode",
  product_code: "notifications.payload.productCode",
  role_code: "notifications.payload.roleCode",
};

/** Query-key roots. The unread-count key is intentionally separate from the list. */
export const NOTIFICATION_KEYS = {
  root: ["notifications"] as const,
  list: ["notifications", "list"] as const,
  unreadCount: ["notifications", "unread-count"] as const,
};
