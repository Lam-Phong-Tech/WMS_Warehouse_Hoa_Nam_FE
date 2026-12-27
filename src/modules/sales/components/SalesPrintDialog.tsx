/**
 * Hộp chọn mẫu in, dùng chung cho mọi nút in chứng từ bán hàng: chọn mẫu, chọn in ra giấy hay
 * tải file PDF, Excel, và xem trước đúng phiếu sẽ ra.
 */
import { useMemo, useState } from "react";
import {
  actionIcon,
  ActionButton,
  type ActionKind,
} from "@/shared/components/actions";
import { toast } from "sonner";
import {
  FormControlLabel,
  Radio,
  RadioGroup,
  UiDialog,
  UiStatusBadge,
} from "@/shared/ui";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import type { SalesInvoice } from "@/modules/sales/services/sales-invoice.service";
import { SalesPrintPreview } from "./SalesPrintPreview";
import { buildPrintSheet } from "./sales-print-sheet";
import {
  SALES_PRINT_TEMPLATES,
  suggestPrintTemplate,
  type SalesPrintTemplate,
} from "./sales-print-templates";
import "./sales-invoice.css";

type Output = "print" | "pdf" | "xlsx";
const OUTPUTS: Array<[Output, ActionKind]> = [
  ["print", "print"],
  ["pdf", "exportPdf"],
  ["xlsx", "exportExcel"],
];
const MIME = {
  pdf: "application/pdf",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
};

function download(data: ArrayBuffer, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Có trình duyệt đọc file sau khi bấm, thu hồi ngay thì file tải về bị rỗng.
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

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
  const [output, setOutput] = useState<Output>("print");
  const [busy, setBusy] = useState(false);
  const sheets = useMemo(
    () => invoices.map((invoice) => buildPrintSheet(invoice, template)),
    [invoices, template],
  );
  const stem =
    invoices.length > 1
      ? `Toa-hang-${invoices.length}-chung-tu`
      : invoices[0].invoice_no.replace(/[\\/:*?"<>|]+/g, "-");
  const outputText: Record<Output, [name: string, detail: string]> = {
    print: [copy("In", "Print"), copy("Ra máy in", "To a printer")],
    pdf: ["PDF", copy("Tải file để gửi", "A file to send")],
    xlsx: ["Excel", copy("Tải file để sửa", "A file to edit")],
  };
  const submit = async () => {
    if (output === "print") return onPrint(template);
    setBusy(true);
    try {
      // Thư viện tạo file chỉ tải khi cần, không làm nặng trang danh sách.
      const data =
        output === "pdf"
          ? await (await import("./sales-print-pdf")).buildSalesPdf(sheets)
          : await (await import("./sales-print-excel")).buildSalesExcel(sheets);
      const filename = `${stem}.${output}`;
      download(data, MIME[output], filename);
      toast.success(`${copy("Đã tải file", "Downloaded")} ${filename}`);
      onClose();
    } catch {
      toast.error(
        copy(
          "Chưa tạo được file. Kiểm tra mạng rồi bấm tải lại.",
          "The file could not be created. Check your connection and try again.",
        ),
      );
    } finally {
      setBusy(false);
    }
  };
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
      maxWidth="lg"
      onClose={busy ? undefined : onClose}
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
          <ActionButton
            kind="cancel"
            appearance="tonal"
            disabled={busy}
            onClick={onClose}
          />
          <ActionButton
            kind={OUTPUTS.find(([key]) => key === output)![1]}
            loading={busy}
            onClick={() => void submit()}
          >
            {output === "print"
              ? copy("In", "Print")
              : output === "pdf"
                ? copy("Tải PDF", "Download PDF")
                : copy("Tải Excel", "Download Excel")}
          </ActionButton>
        </>
      }
    >
      <div className="si-printer">
        <div>
          <RadioGroup
            className="si-templates"
            aria-label={copy("Mẫu in", "Print template")}
            value={template}
            onChange={(_event, value) =>
              setTemplate(value as SalesPrintTemplate)
            }
          >
            {SALES_PRINT_TEMPLATES.map((key) => (
              <FormControlLabel
                key={key}
                value={key}
                disabled={busy}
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
          <p className="si-printer__label" id="si-printer-output">
            {copy("Xuất ra", "Output")}
          </p>
          <RadioGroup
            className="si-outputs"
            aria-labelledby="si-printer-output"
            value={output}
            onChange={(_event, value) => setOutput(value as Output)}
          >
            {OUTPUTS.map(([key, kind]) => (
              <FormControlLabel
                key={key}
                value={key}
                disabled={busy}
                className={`si-outputs__item is-${key}`}
                control={<Radio size="small" />}
                disableTypography
                label={
                  <span className="si-outputs__text">
                    {actionIcon(kind)}
                    <b>{outputText[key][0]}</b>
                    <small>{outputText[key][1]}</small>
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
        </div>
        <SalesPrintPreview
          sheets={sheets}
          filename={output === "print" ? null : `${stem}.${output}`}
          excel={output === "xlsx"}
        />
      </div>
    </UiDialog>
  );
}
