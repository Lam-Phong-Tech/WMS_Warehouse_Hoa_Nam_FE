import type { ReactNode } from "react";
import { UiAlert, UiStatusBadge } from "@/shared/ui";
import { ActionButton } from "@/shared/components/actions";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT } from "@/shared/i18n/useT";
import { parseDateTime } from "@/shared/utils/date-time";
import { formatQuantity } from "@/shared/utils/format-number";
import { MisaHistory } from "@/modules/inbound/components/InboundMisaAccounting";
import { ViewField } from "@/modules/inbound/components/InboundReceiptForm";
import { inboundTime } from "@/modules/inbound/components/inbound-receipt-history";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import { useSalesBadge } from "@/modules/sales/components/sales-invoice-status";
import type { WarehouseSalesInvoice } from "@/modules/sales/services/sales-invoice.service";
import type { OutboundDetail } from "@/modules/outbound/services/alignedOutboundService";
import type { OutwardVoucher } from "@/modules/outbound/services/outward-voucher.service";
import {
  OutboundIssueLines,
  type OutboundIssueLine,
} from "./OutboundIssueLines";
import "@/modules/inbound/components/inbound-draft.css";

/** Ngày viết như phiếu nhập kho. */
const day = (value?: string | null) =>
  value ? parseDateTime(value).format("DD/MM/YYYY") : "";

/** Trạng thái MISA của phiếu xuất và việc cần làm, cùng khuôn với phần Kế toán (MISA) của phiếu nhập. */
function MisaNotice({
  misa,
  editButton,
  actionButton,
}: {
  misa: OutwardVoucher["misa"];
  editButton: ReactNode;
  actionButton: (action: "resend" | "resolve_diff") => ReactNode;
}) {
  const t = useT();
  const copy = usePromotionCopy();
  const badge = useSalesBadge()({ status: "CONFIRMED", misa });
  const notice = {
    SENT: (
      <UiAlert
        tone="info"
        title={`${copy("Đã gửi đề nghị lúc", "Request sent at")} ${inboundTime(misa.sent_at ?? undefined)} · ${copy(
          "chờ kế toán bấm “Sinh chứng từ” trên MISA",
          "waiting for accounting to create the voucher in MISA",
        )}`}
      >
        {copy(
          "Sửa phiếu thì hệ thống cập nhật đúng đề nghị cũ, không tạo trùng; hủy phiếu thì xóa đề nghị. Kho xuất thiếu thì MISA được cập nhật theo số thực xuất.",
          "Editing the slip updates the same request and never duplicates it; cancelling removes the request. If the warehouse issues short, MISA is updated to the issued quantity.",
        )}
      </UiAlert>
    ),
    CREATED: (
      <UiAlert
        tone="success"
        title={`${copy("MISA đã sinh chứng từ lúc", "MISA created the voucher at")} ${inboundTime(misa.created_at ?? undefined)}${misa.refno ? ` · ${misa.refno}` : ""}`}
      >
        {t("inbound.misa.banner.createdBody")}
      </UiAlert>
    ),
    DIFF: (
      <UiAlert
        tone="warning"
        title={copy(
          "Số thực xuất khác MISA",
          "Issued quantity differs from MISA",
        )}
        action={actionButton("resolve_diff")}
      >
        {copy(
          "MISA đã sinh chứng từ trước khi kho xuất. Sửa số lượng trên MISA theo số thực xuất.",
          "MISA created the voucher before the goods were issued. Correct the quantity in MISA to the issued quantity.",
        )}
      </UiAlert>
    ),
    ERROR: (
      <UiAlert
        tone="error"
        title={copy("MISA không nhận cập nhật", "MISA rejected the update")}
        action={actionButton("resend")}
      >
        {misa.error}
      </UiAlert>
    ),
    REMOVED: (
      <UiAlert tone="info" title={t("inbound.misa.banner.removedTitle")}>
        {copy(
          "Phiếu đã hủy nên WMS xóa đề nghị xuất kho trên MISA.",
          "The slip was cancelled, so WMS removed the issue request from MISA.",
        )}
      </UiAlert>
    ),
    DRAFT: null,
  }[misa.status ?? "DRAFT"];
  return (
    <section className="hn-inbound-misa">
      <div className="hn-inbound-misa-heading-row">
        <h2 className="hn-inbound-misa-heading">{t("inbound.misa.heading")}</h2>
        <UiStatusBadge tone={badge.tone} label={badge.label} />
        {editButton ? (
          <span className="hn-inbound-misa-heading-row__action">
            {editButton}
          </span>
        ) : null}
      </div>
      {notice}
    </section>
  );
}

/**
 * Tab Tổng quan của phiếu xuất kho: phần Kế toán (MISA), thông tin phiếu và hàng xuất ở dạng ô chỉ
 * xem như phiếu nhập kho. Không có giá. `source` là phiếu gửi MISA hoặc chứng từ bán hàng gốc
 * (máy chủ đã bỏ giá); phiếu từ toa hoặc yêu cầu xuất thì không có.
 */
export function OutboundIssueOverview({
  detail,
  voucher,
  invoice,
  attachments,
  editButton,
  misaAction,
  onOpenInvoice,
  openingInvoice,
}: {
  detail: OutboundDetail;
  voucher?: OutwardVoucher;
  invoice?: WarehouseSalesInvoice;
  attachments: ReactNode;
  editButton: ReactNode;
  misaAction: (action: "resend" | "resolve_diff") => ReactNode;
  onOpenInvoice: () => void;
  openingInvoice: boolean;
}) {
  const t = useT();
  const copy = usePromotionCopy();
  const { document: doc } = detail;
  const { outwardVoucher: outward, salesInvoice } = doc;
  const posted = doc.status === "POSTED";
  const source = voucher ?? invoice;
  const customer = source?.customer;
  const form = source?.form;
  const warehouseCode = (doc.warehouseLabel ?? "").split(" - ")[0];
  const person = (...parts: Array<string | null | undefined>) =>
    parts.filter((part) => part && part !== "-").join(" · ") || EMPTY_TEXT;

  const lines: OutboundIssueLine[] = source
    ? source.lines.map((line) => ({
        key: String(line.line_no),
        sku: line.sku_code,
        name: line.sku_name,
        unit: line.unit,
        warehouse: line.warehouse_code ?? warehouseCode,
        qty: line.qty,
        issued: line.issued_qty ?? null,
        promotion:
          "is_promotion" in line ? line.is_promotion : Boolean(line.is_gift),
        debit: "cost_account" in line ? line.cost_account : null,
        credit: "stock_account" in line ? line.stock_account : null,
      }))
    : detail.lines.map((line) => ({
        key: line.id,
        sku: line.skuCode || line.productId,
        name: line.skuName ?? "",
        unit: line.unit ?? null,
        warehouse: warehouseCode,
        qty: line.expected,
        issued: line.scanned,
        promotion: false,
        debit: null,
        credit: null,
      }));

  const typeLabel = outward
    ? outward.type === "SALE"
      ? copy("Phiếu xuất bán hàng", "Sales issue slip")
      : copy("Phiếu xuất khác", "Other issue slip")
    : salesInvoice
      ? copy("Theo chứng từ bán hàng", "From a sales voucher")
      : copy(
          "Toa hoặc yêu cầu xuất, không gửi MISA",
          "Issue request, not sent to MISA",
        );

  return (
    <div className="hn-inbound-draft hn-inbound-form">
      {outward?.misa.status ? (
        <MisaNotice
          misa={outward.misa}
          editButton={editButton}
          actionButton={misaAction}
        />
      ) : null}

      <div className="hn-inbound-form__top">
        <div>
          <div>
            <span>{t("reverse.detail.fieldCreatedBy")}:</span>{" "}
            {person(
              doc.createdBy,
              doc.createdAt ? inboundTime(doc.createdAt) : "",
            )}
          </div>
          <div>
            <span>{t("outbound.detail.fieldScannedBy")}:</span>{" "}
            {person(doc.scannedByNames?.join(", "))}
          </div>
          {doc.status === "CANCELLED" ? (
            doc.cancelledBy ? (
              <div>
                <span>{t("outbound.detail.fieldCancelledBy")}:</span>{" "}
                {doc.cancelledBy}
              </div>
            ) : null
          ) : (
            <div>
              <span>{copy("Ghi nhận xuất lúc", "Issued at")}:</span>{" "}
              {posted
                ? person(
                    doc.postedAt ? inboundTime(doc.postedAt) : "",
                    doc.postedBy,
                  )
                : t("inbound.detail.infoNotPostedYet")}
            </div>
          )}
        </div>
        <div className="hn-inbound-form__total">
          <span>
            {posted
              ? copy("Tổng số thực xuất", "Total issued")
              : copy("Tổng số lượng", "Total quantity")}
          </span>
          <b>{formatQuantity(posted ? doc.scanned : doc.expected)}</b>
        </div>
      </div>

      <div className="hn-inbound-form__grid">
        <ViewField
          label={copy("Loại phiếu xuất", "Issue type")}
          value={typeLabel}
        />
        {salesInvoice ? (
          <ViewField
            label={copy("Số chứng từ bán hàng", "Sales voucher no.")}
            value={
              <span className="hn-outbound-issue__source">
                {salesInvoice.invoiceNo}
                <ActionButton
                  kind="view"
                  appearance="flat"
                  disabled={openingInvoice}
                  onClick={onOpenInvoice}
                >
                  {copy("Xem chứng từ bán hàng", "View sales voucher")}
                </ActionButton>
              </span>
            }
          />
        ) : outward ? (
          <ViewField
            label={copy("Số chứng từ bán hàng", "Sales voucher no.")}
          />
        ) : (
          <ViewField
            label={t("outbound.list.colRequestNo")}
            value={doc.requestNo}
          />
        )}
        <ViewField
          label={copy("Ngày chứng từ", "Voucher date")}
          required
          value={day(voucher?.doc_date ?? doc.date)}
        />
        <ViewField
          label={copy("Ngày hạch toán", "Posting date")}
          required
          value={
            source
              ? [day(source.posting_date), source.posting_time]
                  .filter(Boolean)
                  .join(" ")
              : day(doc.date)
          }
        />
        <ViewField
          label={copy("Số phiếu xuất", "Issue slip no.")}
          value={doc.code}
        />
        <ViewField
          label={copy("Kho xuất", "Issuing warehouse")}
          required
          value={doc.warehouseLabel}
        />
        {source ? (
          <ViewField
            label={copy("Khách hàng", "Customer")}
            wide
            value={person(customer?.code, customer?.name)}
          />
        ) : null}
        <ViewField
          label={copy("Địa chỉ", "Address")}
          wide
          value={customer?.address || doc.recipientAddress}
        />
        <ViewField
          label={copy("Người nhận", "Recipient")}
          value={doc.recipientName}
        />
        <ViewField
          label={copy("Điện thoại", "Phone")}
          value={customer?.phone || doc.recipientPhone}
        />
        {source ? (
          <ViewField
            label={copy("Nhân viên bán hàng", "Salesperson")}
            value={form?.employee_name}
          />
        ) : null}
        <ViewField
          label={copy("Lý do xuất", "Issue reason")}
          wide={!source}
          value={form?.issue_reason || doc.note}
        />
        {source ? (
          <div className="hn-inbound-form__docs is-wide">
            <span>{t("inbound.receiptView.attachedWith")}</span>
            <b>{form?.issue_attachments || EMPTY_TEXT}</b>
            {t("inbound.receiptView.originalDocs")}
          </div>
        ) : null}
        {voucher ? (
          <ViewField
            label={copy("Tham chiếu", "Reference")}
            wide
            value={voucher.form.reference}
          />
        ) : null}
        <div className="is-wide">
          <h3>{copy("Hàng xuất", "Goods issued")}</h3>
          <OutboundIssueLines
            lines={lines}
            notes={source?.line_notes ?? []}
            posted={posted}
            showAccounts={Boolean(voucher)}
          />
        </div>
        <div className="is-wide">{attachments}</div>
        {voucher?.misa.status ? (
          <div className="is-wide">
            <MisaHistory
              t={t}
              // Máy chủ trả mới nhất trước; bảng nhật ký dùng chung xếp cũ trước.
              events={voucher.events.toReversed().map((event, index) => ({
                id: `${event.occurred_at}-${index}`,
                occurredAt: event.occurred_at,
                message: event.message,
                actorName: event.actor_name ?? "",
              }))}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
