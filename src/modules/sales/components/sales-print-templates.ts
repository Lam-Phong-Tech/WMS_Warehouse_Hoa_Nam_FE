/**
 * Bốn mẫu in toa hàng theo file "Mẫu cần làm.xlsx" của khách. Mẫu chỉ quyết định cột và dòng
 * nào luôn có; khoản tiền đang có trên chứng từ mà mẫu không nêu vẫn in thêm dòng, để các dòng
 * cộng lại đúng bằng tổng tiền thanh toán.
 */
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";

export type SalesPrintTemplate = "FREIGHT" | "TWO_CK" | "ONE_CK" | "BASIC";

export const SALES_PRINT_TEMPLATES: SalesPrintTemplate[] = [
  "FREIGHT",
  "TWO_CK",
  "ONE_CK",
  "BASIC",
];

/** Mẫu hợp với các khoản đang có trên chứng từ. */
export function suggestPrintTemplate({
  totals,
}: Pick<SalesInvoice, "totals">): SalesPrintTemplate {
  if (totals.freight_amount) return "FREIGHT";
  if (totals.ck_tt_amount || totals.promo_pay_now_amount) return "TWO_CK";
  if (totals.ck_bh_amount) return "ONE_CK";
  return "BASIC";
}
