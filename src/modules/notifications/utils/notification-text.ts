import { useCallback } from "react";
import { useT, tStatic, type TranslateFn } from "@/shared/i18n/useT";
import { useLanguageStore, type Language } from "@/shared/i18n/language.store";
import type { NotificationContentKey } from "@/shared/i18n/messages.notification-content";
import type { NotificationItem } from "../types/notification.types";

const events: Readonly<Record<string, NotificationContentKey>> = {
  "inbound.created": "inboundCreated",
  "inbound.scan_started": "inboundScanning",
  "inbound.completed": "inboundCompleted",
  "inbound.cancelled": "inboundCancelled",
  "outbound.created": "outboundCreated",
  "outbound.scan_started": "outboundScanning",
  "outbound.posted": "outboundPosted",
  "outbound.cancelled": "outboundCancelled",
  "inbound.sku_info_pending": "inboundSkuPending",
  "reversal.created": "reversalCreated",
  "reversal.posted": "reversalPosted",
  "reversal.cancelled": "reversalCancelled",
  "stock.shortage_detected": "stockShortage",
  "role.permissions_changed": "rolePermissions",
  "warranty.case_created": "warrantyCreated",
  "warranty.status_changed": "warrantyStatus",
};
/** Khớp LABEL_LIMIT ở Modules/Warehouse/app/Events/MisaCatalogLinked.php. */
const MISA_LINKED_NAMED = 5;
const states = {
  RECEIVED: "received",
  CHECKING: "checking",
  REPAIRING: "repairing",
  READY: "ready",
  READY_FOR_RETURN: "ready",
  RETURNED: "returned",
  COMPLETED: "completed",
  CANCELLED: "cancelled",
  ACTIVE: "active",
  INACTIVE: "inactive",
  LOCKED: "locked",
} as const;

/** Tên trạng thái theo ngôn ngữ đang chọn; mã lạ thì trả nguyên. */
export function notificationStateLabel(raw: string, t: TranslateFn): string {
  return Object.hasOwn(states, raw)
    ? t(`notifications.content.states.${states[raw as keyof typeof states]}`)
    : raw;
}

/** Localize system templates at display time; never rewrite cached API data or custom messages. */
export function localizeNotification(
  item: NotificationItem,
  language: Language,
  t: TranslateFn,
) {
  if (item.content_access === "DENIED") {
    return {
      title: t("notifications.accessDenied.title"),
      body: t("notifications.accessDenied.body"),
    };
  }
  const original = { title: item.title, body: item.body };
  const systemEvent =
    Object.hasOwn(events, item.event_key) ||
    item.event_key === "user.account_changed" ||
    item.event_key === "security.alert_raised";
  /**
   * Bản BE cũ đã lưu sẵn câu tiếng Việt dùng từ vay "case". Chuông thông báo
   * đọc đúng dòng đã lưu đó (language = vi trả nguyên bản), nên đổi tại đây để
   * các thông báo đã có — kể cả trước khi backfill DB — hiện "ca" ngay. Chỉ áp
   * cho hai event bảo hành; nội dung tự soạn khác không bị chạm.
   */
  if (language === "vi") {
    // Thông báo hệ thống do BE sinh từng lưu lẫn thuật ngữ tiếng Anh: tên
    // endpoint ("Post Issue" / "Post Receipt"), nghiệp vụ ("Reversal",
    // "movement") và mã trạng thái bảo hành ("REPAIRING", "COMPLETED"…).
    // Người dùng Việt đọc chuông phải thấy hành động/trạng thái nghiệp vụ,
    // không phải mã kỹ thuật. Chỉ đổi event hệ thống, không chạm tin tự soạn.
    const statusLabels = new Map(
      Object.entries(states).map(([code, key]) => [
        code,
        t(`notifications.content.states.${key}`),
      ]),
    );
    const statusPattern = new RegExp(
      `\\b(${[...statusLabels.keys()]
        .sort((left, right) => right.length - left.length)
        .join("|")})\\b`,
      "g",
    );
    const operationalTerms = (value: string) =>
      systemEvent
        ? value
            // Bản BE cũ ghi "(reversal)" ngay sau tên phiếu; bỏ hẳn thay vì
            // để lại một từ tiếng Anh trong tiêu đề tiếng Việt. Bản còn cũ
            // hơn nối thẳng "reversal" (không ngoặc) nên gộp luôn trường hợp
            // đó để không thành "phiếu điều chỉnh phiếu điều chỉnh".
            .replace(/ \(reversal\)/gi, "")
            .replace(/\b(phiếu điều chỉnh)\s+reversal\b/gi, "$1")
            .replace(/\bPost Issue\b/g, "ghi nhận xuất kho")
            .replace(/\bPost Receipt\b/g, "ghi nhận nhập kho")
            .replace(/\bPost\b/g, "ghi nhận")
            .replace(
              /\breversal\b/gi,
              (_match: string, offset: number, source: string) => {
                // "Reversal" đứng đầu câu vẫn phải viết hoa.
                const before = source.slice(0, offset).trimEnd();
                return !before || /[.!?]$/.test(before)
                  ? "Phiếu điều chỉnh"
                  : "phiếu điều chỉnh";
              },
            )
            .replace(/\bmovement\b/gi, "biến động")
            .replace(statusPattern, (code) => statusLabels.get(code) ?? code)
        : value;
    const title = operationalTerms(item.title);
    const body = operationalTerms(item.body);
    if (
      item.event_key === "warranty.case_created" ||
      item.event_key === "warranty.status_changed"
    ) {
      const toCa = (value: string) =>
        value
          .replace(/Case bảo hành/g, "Ca bảo hành")
          .replace(/case bảo hành/g, "ca bảo hành");
      return { title: toCa(title), body: toCa(body) };
    }
    return { title, body };
  }
  const payload = item.payload ?? {};
  const text = (...values: unknown[]): string => {
    for (const value of values) {
      if (
        (typeof value === "string" || typeof value === "number") &&
        String(value).trim()
      )
        return String(value).trim();
    }
    return "—";
  };
  const status = (value: unknown) => notificationStateLabel(text(value), t);
  let key: NotificationContentKey | undefined = Object.hasOwn(
    events,
    item.event_key,
  )
    ? events[item.event_key]
    : undefined;
  if (item.event_key === "user.account_changed")
    key =
      payload.action === "CREATE"
        ? "userCreated"
        : payload.action === "UPDATE"
          ? "userUpdated"
          : payload.action === "AUTO_LOCK"
            ? "userLocked"
            : undefined;
  if (item.event_key === "sku.misa_linked") key = "skuMisaLinked";
  if (item.event_key === "catalog.misa_linked")
    key =
      item.subject_type === "unit" ? "unitMisaLinked" : "categoryMisaLinked";
  if (item.event_key === "security.alert_raised") {
    key =
      payload.reason_code === "LOGIN_THROTTLED"
        ? "securityThrottled"
        : payload.reason_code === "LOGIN_DENIED"
          ? "securityDenied"
          : undefined;
  }
  if (!key) return original;
  const legacyDocument = item.body.match(
    /(?:Phiếu (?:nhập|xuất|điều chỉnh)|Reversal)\s+([A-Za-z0-9][A-Za-z0-9._/-]*)/u,
  )?.[1];
  const legacyStatus = item.body.match(/chuyển từ (\w+) sang (\w+)/u);
  const legacyAccount = item.body.match(
    /^Tài khoản (.+) bị từ chối đăng nhập vì đang ở trạng thái (\w+)\.?$/u,
  );
  const skus = Array.isArray(payload.sku_codes)
    ? payload.sku_codes
        .filter((code): code is string => typeof code === "string")
        .join(", ")
    : undefined;
  const vars = {
    document: text(
      payload.doc_no,
      payload.document_no,
      payload.reversal_no,
      legacyDocument,
      payload.document_id,
    ),
    product: text(payload.product_code),
    skus: text(skus, item.body.match(/\(([^)]+)\)/u)?.[1]),
    role: text(payload.role_code, item.body.match(/vai trò (\S+)/u)?.[1]),
    case: text(
      payload.case_code,
      item.body.match(
        /(?:Ca|Case|Hồ sơ) bảo hành ([A-Za-z0-9][A-Za-z0-9._/-]*)/u,
      )?.[1],
    ),
    from: status(payload.from_status ?? legacyStatus?.[1]),
    to: status(payload.to_status ?? payload.status ?? legacyStatus?.[2]),
    connection: text(payload.connection),
    // BE chỉ nêu tên vài mục đầu, phần còn lại hiện dạng "+N".
    items: text(payload.items),
    more:
      Number(payload.count) > MISA_LINKED_NAMED
        ? ` (+${Number(payload.count) - MISA_LINKED_NAMED})`
        : "",
    account: text(payload.username, legacyAccount?.[1], payload.user_id),
    status: status(payload.status ?? legacyAccount?.[2]),
  };
  return {
    title: t(`notifications.content.${key}.title`, vars),
    body: t(`notifications.content.${key}.body`, vars),
  };
}

export function useNotificationText() {
  const language = useLanguageStore((state) => state.language);
  const t = useT();
  return useCallback(
    (item: NotificationItem) => localizeNotification(item, language, t),
    [language, t],
  );
}

/** Read the current locale for a newly received toast or browser notification. */
export function getNotificationText(item: NotificationItem) {
  return localizeNotification(
    item,
    useLanguageStore.getState().language,
    tStatic,
  );
}
