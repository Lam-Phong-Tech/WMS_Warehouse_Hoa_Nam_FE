/**
 * Vỏ drawer chi tiết của nhóm App PV (đơn hàng, khách hàng) trên khung drawer
 * phiếu nhập/xuất (inbound-scan-drawer.css): trượt từ phải, tab Mở rộng ở mép trái.
 */
import { useId, useState, type ReactNode } from "react";
import { Drawer, UiIcon } from "@/shared/ui";
import { useT } from "@/shared/i18n/useT";
import { guardBackdropClose } from "@/shared/utils/dialogGuard";
import "@/modules/inbound/pages/inbound-list.css";
import "@/modules/inbound/pages/inbound-scan-drawer.css";
import "./pv-orders-list.css";
import "./pv-order-drawer.css";

export function PvDetailDrawer({
  openId,
  onClose,
  children,
}: {
  /** Bản ghi đang mở; null là đóng. */
  openId: string | null;
  onClose: () => void;
  /** Nội dung theo bản ghi; đặt `titleId` làm id của tiêu đề. */
  children: (shownId: string, titleId: string) => ReactNode;
}) {
  const t = useT();
  const titleId = useId();
  const [expanded, setExpanded] = useState(false);
  // Giữ bản ghi vừa xem trong lúc drawer trượt đóng để nội dung không chớp trống.
  const [shownId, setShownId] = useState(openId);
  if (openId !== null && openId !== shownId) setShownId(openId);

  return (
    <Drawer
      anchor="right"
      open={openId !== null}
      onClose={guardBackdropClose(onClose)}
      className={`hn-inbound-scan-drawer hn-pvo-drawer${expanded ? " is-expanded" : ""}`}
      slotProps={{ paper: { "aria-labelledby": titleId } }}
    >
      <button
        type="button"
        className="hn-inbound-scan-expand"
        aria-expanded={expanded}
        onClick={() => setExpanded((current) => !current)}
      >
        <span aria-hidden="true" className="hn-inbound-scan-expand__chev">
          <UiIcon name="angle-left" size="sm" />
        </span>
        <span className="hn-inbound-scan-expand__text">
          {t(expanded ? "inbound.receive.collapse" : "inbound.receive.expand")}
        </span>
      </button>
      {shownId ? children(shownId, titleId) : null}
    </Drawer>
  );
}
