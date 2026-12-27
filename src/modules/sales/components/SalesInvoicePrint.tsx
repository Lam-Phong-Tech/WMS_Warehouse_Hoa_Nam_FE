/**
 * In toa hàng ra máy in theo mẫu chọn ở SalesPrintDialog. In được nhiều chứng từ một lần, mỗi
 * chứng từ một trang. Chỉ hiện khi in.
 */
import { useEffect } from "react";
import { createPortal } from "react-dom";
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";
import { SalesPrintSheet } from "./SalesPrintSheet";
import { buildPrintSheet } from "./sales-print-sheet";
import type { SalesPrintTemplate } from "./sales-print-templates";

export function SalesInvoicePrint({
  invoices,
  template,
  onDone,
}: {
  invoices: SalesInvoice[];
  template: SalesPrintTemplate;
  onDone: () => void;
}) {
  useEffect(() => {
    // Chờ một nhịp vẽ để bản in đã nằm trong trang trước khi mở hộp in.
    const timer = window.setTimeout(() => {
      window.print();
      onDone();
    }, 50);
    return () => window.clearTimeout(timer);
  }, [invoices, onDone]);
  return createPortal(
    <div className="si-print-root" aria-hidden="true">
      {invoices.map((invoice) => (
        <SalesPrintSheet
          key={invoice.id}
          sheet={buildPrintSheet(invoice, template)}
        />
      ))}
    </div>,
    document.body,
  );
}
