/** Hộp chọn mẫu in phiếu xuất kho; hàng ở hai kho thì in hoặc tải chung hai phiếu. */
import { useCallback } from "react";
import { PrintDialog } from "@/shared/print/PrintDialog";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import type { OutboundDetail } from "@/modules/outbound/services/alignedOutboundService";
import {
  buildOutboundPrintSheet,
  type OutboundPrintTemplate,
} from "./outbound-print-sheet";

export function OutboundPrintDialog({
  details,
  onClose,
}: {
  details: OutboundDetail[];
  onClose: () => void;
}) {
  const copy = usePromotionCopy();
  const build = useCallback(
    (template: OutboundPrintTemplate) =>
      details.map((detail) => buildOutboundPrintSheet(detail, template)),
    [details],
  );
  return (
    <PrintDialog<OutboundPrintTemplate>
      title={copy("Chọn mẫu in phiếu xuất", "Choose an issue slip template")}
      templates={[
        {
          key: "ACTUAL",
          name: copy("Mẫu 1: Có thực xuất", "Template 1: With actual quantity"),
          detail: copy(
            "Số lượng trên phiếu và số thực xuất",
            "Ordered and actually issued quantity",
          ),
        },
        {
          key: "PLAIN",
          name: copy(
            "Mẫu 2: Không thực xuất",
            "Template 2: Without actual quantity",
          ),
          detail: copy("Chỉ số lượng trên phiếu", "Ordered quantity only"),
        },
        {
          key: "CODES",
          name: copy(
            "Mẫu 3: Kèm serial, mã thùng",
            "Template 3: With serials and cartons",
          ),
          detail: copy(
            "Như mẫu 1, thêm mã dưới từng sản phẩm",
            "Template 1 plus the codes under each product",
          ),
        },
      ]}
      initial="ACTUAL"
      build={build}
      fileStem={`Phieu-xuat-${details.map((row) => row.document.code).join("-")}`}
      hint={copy(
        "Số thùng đếm theo mã thùng của hàng đã quét, chưa quét thì để trống.",
        "Cartons are counted from the scanned goods and left blank before scanning.",
      )}
      onClose={onClose}
    />
  );
}
