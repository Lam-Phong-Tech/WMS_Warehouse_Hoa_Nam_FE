import { ROUTES } from "@/shared/constants/routes";
import { tStatic } from "@/shared/i18n/useT";
import type { NotificationItem } from "@/modules/notifications/types/notification.types";

export interface NotificationLink {
  path: string;
  label: string;
}

/**
 * Map 1 thông báo sang route mở đúng màn/modal chi tiết nghiệp vụ liên quan.
 * Dùng tiền tố `event_key` (không dùng `subject_type` một mình) vì
 * `subject_type = "stock_document"` dùng chung cho cả phiếu nhập lẫn phiếu
 * xuất — chỉ `event_key` (vd "inbound.completed" vs "outbound.posted") mới
 * phân biệt được. Trả về null khi không có target rõ ràng (thông báo về
 * role/user/security, hoặc "stock.shortage_detected" không tự phân biệt
 * được là phiếu nhập hay phiếu xuất từ payload).
 */
export function resolveNotificationLink(
  item: NotificationItem,
): NotificationLink | null {
  if (item.content_access === "DENIED" || !item.subject_id) return null;

  if (item.event_key.startsWith("inbound.")) {
    return {
      path: `${ROUTES.INBOUND}?screen=IN-03&id=${item.subject_id}`,
      label: tStatic("notifications.link.viewInbound"),
    };
  }
  if (item.event_key.startsWith("outbound.")) {
    return {
      path: `${ROUTES.OUTBOUND}?screen=OUT-02&id=${item.subject_id}`,
      label: tStatic("notifications.link.viewOutbound"),
    };
  }
  if (item.event_key.startsWith("sales.")) {
    return {
      path: `${ROUTES.SALES_INVOICES}?id=${item.subject_id}`,
      label: tStatic("notifications.link.viewSales"),
    };
  }
  if (item.event_key === "sku.misa_linked") {
    return {
      path: `${ROUTES.MASTER_DATA}?sku_id=${item.subject_id}`,
      label: tStatic("notifications.link.viewSku"),
    };
  }
  if (item.event_key.startsWith("reversal.")) {
    return {
      path: `${ROUTES.REVERSE}?screen=REV-02&id=${item.subject_id}`,
      label: tStatic("notifications.link.viewReversal"),
    };
  }
  if (item.event_key.startsWith("warranty.")) {
    return {
      path: `${ROUTES.WARRANTY}?screen=WAR-03&id=${item.subject_id}`,
      label: tStatic("notifications.link.viewWarranty"),
    };
  }

  return null;
}
