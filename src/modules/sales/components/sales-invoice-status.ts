import type { UiStatusTone } from "@/shared/ui";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import type {
  DiscountKind,
  SalesInvoice,
  SalesInvoiceListItem,
  SalesIssueStatus,
  SalesMisaStatus,
} from "@/modules/sales/services/sales-invoice.service";

export const MISA_TONE: Record<SalesMisaStatus, UiStatusTone> = {
  DRAFT: "neutral",
  SENT: "info",
  CREATED: "success",
  DIFF: "warning",
  ERROR: "error",
  REMOVED: "neutral",
};

export const ISSUE_TONE: Record<SalesIssueStatus, UiStatusTone> = {
  WAITING: "info",
  SCANNING: "warning",
  POSTED: "success",
  SHORT: "warning",
  CANCELLED: "neutral",
};

export function useSalesLabels() {
  const copy = usePromotionCopy();
  const misa: Record<SalesMisaStatus, string> = {
    DRAFT: copy("Nháp", "Draft"),
    SENT: copy("Đã gửi, chờ sinh", "Sent, awaiting voucher"),
    CREATED: copy("Đã sinh chứng từ", "Voucher created"),
    DIFF: copy("Lệch số lượng", "Quantity mismatch"),
    ERROR: copy("Lỗi, cần gửi lại", "Error, resend needed"),
    REMOVED: copy("Đã xóa đề nghị", "Request removed"),
  };
  const issue: Record<SalesIssueStatus, string> = {
    WAITING: copy("Chờ quét", "Waiting to scan"),
    SCANNING: copy("Đang quét", "Scanning"),
    POSTED: copy("Đã xuất", "Issued"),
    SHORT: copy("Xuất thiếu", "Short issue"),
    CANCELLED: copy("Đã hủy", "Cancelled"),
  };
  const discount: Record<DiscountKind, string> = {
    SLIP: copy(
      "Theo toa hàng (KM + CK bán hàng)",
      "By sales slip (promotion + sales discount)",
    ),
    NONE: copy("Không chiết khấu", "No discount"),
    ITEM: copy("Theo mặt hàng", "By item"),
    PERCENT: copy("Theo % hóa đơn", "By invoice %"),
    AMOUNT: copy("Theo số tiền trên tổng hóa đơn", "By amount on invoice"),
    ITEM_PERCENT: copy("Theo mặt hàng và hóa đơn", "By item and invoice"),
  };
  return { misa, issue, discount };
}

/** Trạng thái chính của chứng từ: hủy, trạng thái MISA, hoặc đã gửi kho khi kho không dùng MISA. */
export function useSalesBadge() {
  const copy = usePromotionCopy();
  const { misa } = useSalesLabels();
  return (
    row: Pick<SalesInvoice | SalesInvoiceListItem, "status"> & {
      misa: { status: SalesMisaStatus | null };
    },
  ): { label: string; tone: UiStatusTone } => {
    if (row.status === "CANCELLED")
      return { label: copy("Đã hủy", "Cancelled"), tone: "neutral" };
    if (row.misa.status)
      return {
        label: misa[row.misa.status],
        tone: MISA_TONE[row.misa.status],
      };
    return {
      label: copy("Không gửi MISA", "Not sent to MISA"),
      tone: "neutral",
    };
  };
}
