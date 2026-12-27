/** Hộp chọn mẫu in, dùng chung cho mọi nút in chứng từ bán hàng. */
import { useCallback } from "react";
import { PrintDialog } from "@/shared/print/PrintDialog";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";
import { buildPrintSheet } from "./sales-print-sheet";
import {
  suggestPrintTemplate,
  type SalesPrintTemplate,
} from "./sales-print-templates";

export function SalesPrintDialog({
  invoices,
  onClose,
}: {
  invoices: SalesInvoice[];
  onClose: () => void;
}) {
  const copy = usePromotionCopy();
  const suggestions = new Set(invoices.map(suggestPrintTemplate));
  // In nhiều chứng từ khác nhau thì không có mẫu nào hợp hết.
  const suggested = suggestions.size === 1 ? [...suggestions][0] : null;
  const build = useCallback(
    (template: SalesPrintTemplate) =>
      invoices.map((invoice) => buildPrintSheet(invoice, template)),
    [invoices],
  );
  return (
    <PrintDialog<SalesPrintTemplate>
      title={
        invoices.length > 1
          ? copy(
              `Chọn mẫu in cho ${invoices.length} chứng từ`,
              `Choose a print template for ${invoices.length} vouchers`,
            )
          : copy("Chọn mẫu in", "Choose a print template")
      }
      templates={[
        {
          key: "FREIGHT",
          name: copy(
            "Mẫu 1: Toa hàng - VC",
            "Template 1: Delivery note - freight",
          ),
          detail: copy(
            "CK bán hàng, hỗ trợ cước vận chuyển",
            "Sales discount, freight support",
          ),
        },
        {
          key: "TWO_CK",
          name: copy(
            "Mẫu 2: Toa hàng - 2 CK",
            "Template 2: Delivery note - 2 discounts",
          ),
          detail: copy(
            "CK bán hàng, CK thanh toán",
            "Sales discount, payment discount",
          ),
        },
        {
          key: "ONE_CK",
          name: copy(
            "Mẫu 3: Toa hàng - 1 CK",
            "Template 3: Delivery note - 1 discount",
          ),
          detail: copy("CK bán hàng", "Sales discount"),
        },
        {
          key: "BASIC",
          name: copy("Mẫu 4: Toa hàng", "Template 4: Delivery note"),
          detail: copy(
            "Mẫu đang dùng, gộp chung chiết khấu",
            "Current combined layout",
          ),
        },
      ]}
      initial={suggested ?? "BASIC"}
      suggested={suggested}
      build={build}
      fileStem={
        invoices.length > 1
          ? `Toa-hang-${invoices.length}-chung-tu`
          : invoices[0].invoice_no
      }
      hint={copy(
        "Khoản tiền nào có trên chứng từ mà mẫu không nêu vẫn được in thêm một dòng để cộng đúng tổng tiền.",
        "Any amount on the voucher that the template does not list is still printed as an extra row so the total adds up.",
      )}
      onClose={onClose}
    />
  );
}
