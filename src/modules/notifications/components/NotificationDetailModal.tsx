import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { ActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import { UiButton, UiDialog, UiStatusBadge } from "@/shared/ui";
import { formatDateTime } from "@/shared/utils/format-date";
import { NotificationGlyph } from "@/modules/notifications/components/NotificationGlyph";
import {
  NOTIFICATION_AREA_LABELS,
  NOTIFICATION_SOURCE_MODULE_LABELS,
} from "@/modules/notifications/constants/notification.constants";
import type { NotificationItem } from "@/modules/notifications/types/notification.types";
import {
  notificationCodeEntry,
  notificationStatus,
} from "@/modules/notifications/utils/notification-summary";
import { useNotificationText } from "@/modules/notifications/utils/notification-text";
import { resolveNotificationLink } from "@/modules/notifications/utils/resolve-notification-link";
import "./notification-detail.css";

interface NotificationDetailModalProps {
  item: NotificationItem | null;
  onClose: () => void;
  /** Gọi trước khi điều hướng, vd để đóng bảng chuông thông báo. */
  onNavigate?: () => void;
}

/** Câu thông báo của BE chỉ nêu 5 mã SKU đầu (SendInboundSkuInfoPendingNotification). */
const SKUS_IN_BODY = 5;

/**
 * Hộp chi tiết một thông báo (mẫu 2A): đầu xanh đậm nêu chuyện gì, lúc nào; dưới
 * là nội dung và vài dòng người dùng cần. Payload chỉ hiện trường có nghĩa với
 * người dùng, không in UUID hay mã kỹ thuật.
 */
export function NotificationDetailModal({
  item,
  onClose,
  onNavigate,
}: NotificationDetailModalProps) {
  const t = useT();
  const notificationText = useNotificationText();
  const navigate = useNavigate();
  // Giữ nội dung trong lúc hộp mờ dần, nếu không hộp trống trơn trước khi tắt.
  const [shown, setShown] = useState(item);
  if (item && item !== shown) setShown(item);
  if (!shown) return null;

  const copy = notificationText(shown);
  const link = resolveNotificationLink(shown);
  const code = notificationCodeEntry(shown);
  const status = notificationStatus(shown, t);
  const skus =
    shown.content_access !== "DENIED" && Array.isArray(shown.payload?.sku_codes)
      ? shown.payload.sku_codes
      : [];
  const area =
    NOTIFICATION_AREA_LABELS[shown.event_key.split(".")[0]] ??
    NOTIFICATION_SOURCE_MODULE_LABELS[shown.source_module];

  const rows: Array<[string, ReactNode]> = [];
  if (code) rows.push([t(code.label), <strong>{code.code}</strong>]);
  if (status)
    rows.push([
      t("notifications.page.colStatus"),
      <UiStatusBadge
        tone={status.tone === "danger" ? "error" : status.tone}
        label={status.label}
      />,
    ]);
  if (skus.length > SKUS_IN_BODY)
    rows.push([t("notifications.payload.skuCodes"), skus.join(", ")]);
  rows.push([
    t("notifications.detail.fieldActor"),
    shown.actor_name || t("notifications.detail.actorSystem"),
  ]);
  if (area) rows.push([t("notifications.detail.fieldArea"), t(area)]);

  return (
    <UiDialog
      open={item !== null}
      onClose={onClose}
      className="notification-detail"
      contentReady
      closeButton={{ label: t("common.close"), onClick: onClose }}
      title={
        <span className="notification-detail__head">
          <NotificationGlyph item={shown} />
          <span>
            {copy.title}
            <time dateTime={shown.created_at}>
              {formatDateTime(shown.created_at)}
            </time>
          </span>
        </span>
      }
      actions={
        <>
          <ActionButton kind="close" onClick={onClose}>
            {t("common.close")}
          </ActionButton>
          {link ? (
            <UiButton
              onClick={() => {
                onNavigate?.();
                onClose();
                navigate(link.path);
              }}
              endIcon={
                <svg viewBox="0 0 16 16" aria-hidden="true">
                  <path d="M3 8h10M9 4l4 4-4 4" />
                </svg>
              }
            >
              {link.label}
            </UiButton>
          ) : null}
        </>
      }
    >
      <p className="notification-detail__body">{copy.body}</p>
      <dl className="notification-detail__rows">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </UiDialog>
  );
}
