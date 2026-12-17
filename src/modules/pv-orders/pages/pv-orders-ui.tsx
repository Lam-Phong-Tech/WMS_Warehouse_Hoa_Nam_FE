/**
 * Mảnh UI dùng chung của nhóm "Zalo mini app PV": định dạng tiền/ngày, chip
 * trạng thái, thanh tab trạng thái và vỏ drawer có nút mở rộng toàn màn hình.
 */
import { useState, type ReactNode } from "react";
import { Drawer } from "@/shared/ui";
import { ActionIconButton } from "@/shared/components/actions";
import { ExpandAltOutlined, ShrinkOutlined } from "@/shared/components/icons";
import { useT } from "@/shared/i18n/useT";
import { guardBackdropClose } from "@/shared/utils/dialogGuard";
import type { PvOrderStatus } from "@/modules/pv-orders/types/pv-orders.types";
import { STATUS_TONE, key } from "./pv-orders-utils";

export function StatusChip({ status }: { status: PvOrderStatus }) {
  const t = useT();
  return (
    <span className="pvo-chip" data-tone={STATUS_TONE[status]}>
      {t(key(`pvOrders.status.${status}`))}
    </span>
  );
}

export function Chip({
  tone,
  children,
}: {
  tone?: string;
  children: ReactNode;
}) {
  return (
    <span className="pvo-chip" data-tone={tone}>
      {children}
    </span>
  );
}

export interface StatusTab {
  value: string;
  label: string;
  count?: number;
}

/** Thanh tab trạng thái: không thanh cuộn, tab đang chọn nổi bật (mockup). */
export function StatusTabs({
  tabs,
  value,
  onChange,
  ariaLabel,
}: {
  tabs: StatusTab[];
  value: string;
  onChange: (value: string) => void;
  ariaLabel: string;
}) {
  return (
    <div className="pvo-tabs" role="tablist" aria-label={ariaLabel}>
      {tabs.map((tab) => (
        <button
          key={tab.value || "ALL"}
          type="button"
          role="tab"
          className="pvo-tab"
          aria-selected={tab.value === value}
          onClick={() => onChange(tab.value)}
        >
          {tab.label}
          {tab.count !== undefined ? (
            <span className="pvo-tab-count">{tab.count}</span>
          ) : null}
        </button>
      ))}
    </div>
  );
}

/**
 * Vỏ drawer: tab mở rộng bên trái (mở rộng = 100vw như form Thêm SKU), header,
 * thân cuộn, footer. `dmode` bật bố cục 2 cột (timeline + nội dung).
 */
export function PvDrawer({
  open,
  onClose,
  title,
  meta,
  footer,
  dmode = false,
  children,
  ariaLabel,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  meta?: ReactNode;
  footer?: ReactNode;
  dmode?: boolean;
  children: ReactNode;
  ariaLabel: string;
}) {
  const t = useT();
  const [expanded, setExpanded] = useState(false);
  return (
    <Drawer
      anchor="right"
      open={open}
      onClose={guardBackdropClose(onClose)}
      className={`pvo-drawer${expanded ? " is-expanded" : ""}`}
      slotProps={{ paper: { "aria-label": ariaLabel } }}
    >
      <div className="pvo-drawer-shell">
        <button
          type="button"
          className="pvo-expand"
          aria-pressed={expanded}
          aria-label={
            expanded
              ? t("pvOrders.common.collapse")
              : t("pvOrders.common.expand")
          }
          title={
            expanded
              ? t("pvOrders.common.collapse")
              : t("pvOrders.common.expand")
          }
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded ? <ShrinkOutlined /> : <ExpandAltOutlined />}
        </button>
        <header className="pvo-drawer-head">
          <div>
            <h2>{title}</h2>
            {meta ? <div className="pvo-drawer-head-meta">{meta}</div> : null}
          </div>
          <ActionIconButton
            kind="close"
            label={t("pvOrders.common.close")}
            onClick={onClose}
          />
        </header>
        <div className={`pvo-drawer-body${dmode ? " is-dmode" : ""}`}>
          {children}
        </div>
        {footer ? <footer className="pvo-drawer-foot">{footer}</footer> : null}
      </div>
    </Drawer>
  );
}
