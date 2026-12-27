import { ActionButton } from "@/shared/components/actions";
import { useT } from "@/shared/i18n/useT";
import { UiButton, UiDialog } from "@/shared/ui";
import { NotificationGlyph } from "@/modules/notifications/components/NotificationGlyph";
import "@/modules/notifications/components/notification-detail.css";

/** Pop-up báo phiếu nhập gửi MISA lỗi, cùng kiểu hộp chi tiết thông báo. */
export function InboundMisaErrorDialog({
  open,
  count,
  onClose,
  onView,
}: {
  open: boolean;
  count: number;
  onClose: () => void;
  onView: () => void;
}) {
  const t = useT();
  return (
    <UiDialog
      open={open}
      onClose={onClose}
      className="notification-detail"
      contentReady
      closeButton={{ label: t("common.close"), onClick: onClose }}
      title={
        <span className="notification-detail__head">
          <NotificationGlyph
            item={{ event_key: "inbound.misa_error", severity: "warning" }}
          />
          <span>{t("inbound.misa.list.errorTitle", { count })}</span>
        </span>
      }
      actions={
        <>
          <ActionButton kind="close" onClick={onClose}>
            {t("common.close")}
          </ActionButton>
          <UiButton
            onClick={onView}
            endIcon={
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M3 8h10M9 4l4 4-4 4" />
              </svg>
            }
          >
            {t("inbound.misa.list.errorView")}
          </UiButton>
        </>
      }
    >
      <p className="notification-detail__body">
        {t("inbound.misa.list.errorBody")}
      </p>
    </UiDialog>
  );
}
