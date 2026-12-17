import type { UiStatusTone } from "@/shared/ui";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import type { SalesInvoiceStatus } from "@/modules/sales/services/sales-invoice.service";

export const STATUS_TONE: Record<SalesInvoiceStatus, UiStatusTone> = {
  DRAFT: "info",
  CONFIRMED: "success",
  CANCELLED: "neutral",
};

export function useStatusLabel() {
  const copy = usePromotionCopy();
  return (status: SalesInvoiceStatus) =>
    ({
      DRAFT: copy("Nháp", "Draft"),
      CONFIRMED: copy("Đã chốt", "Confirmed"),
      CANCELLED: copy("Đã hủy", "Cancelled"),
    })[status];
}
