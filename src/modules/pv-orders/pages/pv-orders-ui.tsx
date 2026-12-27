/** Viên trạng thái dùng chung của nhóm "Zalo mini app PV". */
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

export function PointStatusChip({ visible }: { visible: boolean }) {
  const t = useT();
  return (
    <StatusPill
      tone={visible ? "success" : "neutral"}
      label={t(
        visible
          ? "pvOrders.fulfillment.visible"
          : "pvOrders.fulfillment.hidden",
      )}
    />
  );
}
