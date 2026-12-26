/** Hộp chọn mẫu in, dùng chung cho mọi nút in chứng từ bán hàng. */
import { useState } from "react";
import { ActionButton } from "@/shared/components/actions";
import {
  FormControlLabel,
  Radio,
  RadioGroup,
  UiDialog,
  UiStatusBadge,
} from "@/shared/ui";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";
import {
  SALES_PRINT_TEMPLATES,
  suggestPrintTemplate,
  type SalesPrintTemplate,
} from "./sales-print-templates";
import "./sales-invoice.css";

export function SalesPrintDialog({
  invoices,
  onClose,
  onPrint,
}: {
  invoices: SalesInvoice[];
  onClose: () => void;
  onPrint: (template: SalesPrintTemplate) => void;
}) {
  const copy = usePromotionCopy();
  const suggestions = new Set(invoices.map(suggestPrintTemplate));
  // In nhiều chứng từ khác nhau thì không có mẫu nào hợp hết.
  const suggested = suggestions.size === 1 ? [...suggestions][0] : null;
  const [template, setTemplate] = useState<SalesPrintTemplate>(
    suggested ?? "BASIC",
  );
  const text: Record<SalesPrintTemplate, [name: string, detail: string]> = {
    FREIGHT: [
      copy("Mẫu 1: Toa hàng - VC", "Template 1: Delivery note - freight"),
      copy(
        "CK bán hàng, hỗ trợ cước vận chuyển",
        "Sales discount, freight support",
      ),
    ],
    TWO_CK: [
      copy("Mẫu 2: Toa hàng - 2 CK", "Template 2: Delivery note - 2 discounts"),
      copy("CK bán hàng, CK thanh toán", "Sales discount, payment discount"),
    ],
    ONE_CK: [
      copy("Mẫu 3: Toa hàng - 1 CK", "Template 3: Delivery note - 1 discount"),
      copy("CK bán hàng", "Sales discount"),
    ],
    BASIC: [
      copy("Mẫu 4: Toa hàng", "Template 4: Delivery note"),
      copy("Mẫu đang dùng, gộp chung chiết khấu", "Current combined layout"),
    ],
  };
  return (
    <UiDialog
      open
      contentReady
      maxWidth="xs"
      onClose={onClose}
      title={
        invoices.length > 1
          ? copy(
              `Chọn mẫu in cho ${invoices.length} chứng từ`,
              `Choose a print template for ${invoices.length} vouchers`,
            )
          : copy("Chọn mẫu in", "Choose a print template")
      }
      actions={
        <>
          <ActionButton kind="cancel" appearance="tonal" onClick={onClose} />
          <ActionButton kind="print" onClick={() => onPrint(template)}>
            {copy("In", "Print")}
          </ActionButton>
        </>
      }
    >
      <RadioGroup
        className="si-templates"
        aria-label={copy("Mẫu in", "Print template")}
        value={template}
        onChange={(_event, value) => setTemplate(value as SalesPrintTemplate)}
      >
        {SALES_PRINT_TEMPLATES.map((key) => (
          <FormControlLabel
            key={key}
            value={key}
            className="si-templates__item"
            control={<Radio size="small" />}
            disableTypography
            label={
              <span className="si-templates__text">
                <b>{text[key][0]}</b>
                <small>{text[key][1]}</small>
                {key === suggested ? (
                  <UiStatusBadge
                    tone="success"
                    label={copy("Phù hợp", "Best match")}
                  />
                ) : null}
              </span>
            }
          />
        ))}
      </RadioGroup>
      <p className="si-templates__hint">
        {copy(
          "Khoản tiền nào có trên chứng từ mà mẫu không nêu vẫn được in thêm một dòng để cộng đúng tổng tiền.",
          "Any amount on the voucher that the template does not list is still printed as an extra row so the total adds up.",
        )}
      </p>
    </UiDialog>
  );
}
