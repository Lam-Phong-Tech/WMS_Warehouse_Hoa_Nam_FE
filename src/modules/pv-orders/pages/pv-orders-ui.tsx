/** Mảnh UI dùng chung của nhóm "Zalo mini app PV": viên trạng thái, nhãn, thanh tab. */
import type { ReactNode } from "react";
import { useT } from "@/shared/i18n/useT";
import type {
  PvOrderStatus,
  PvQuoteStatus,
} from "@/modules/pv-orders/types/pv-orders.types";
import { QUOTE_TONE, STATUS_TONE, key } from "./pv-orders-utils";

function StatusPill({ tone, label }: { tone: string; label: string }) {
  return (
    <span className="hn-inbound-status hn-pvo-status" data-tone={tone}>
      <i aria-hidden="true" />
      {label}
    </span>
  );
}

export function StatusChip({ status }: { status: PvOrderStatus }) {
  const t = useT();
  return (
    <StatusPill
      tone={STATUS_TONE[status]}
      label={t(key(`pvOrders.status.${status}`))}
    />
  );
}

export function QuoteStatusChip({ status }: { status: PvQuoteStatus }) {
  const t = useT();
  return (
    <StatusPill
      tone={QUOTE_TONE[status]}
      label={t(key(`pvOrders.quotes.${status}`))}
    />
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
