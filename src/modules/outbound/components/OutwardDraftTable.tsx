import { rowActivationProps } from "@/shared/components/data-display/row-activation";
import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT } from "@/shared/i18n/useT";
import { formatDate } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import type { OutwardDraft } from "@/modules/outbound/services/outward-voucher.service";

/** Phiếu xuất kho còn nháp hoặc bị MISA từ chối; bấm để sửa và gửi lại. */
export function OutwardDraftTable({
  rows,
  offset,
  onOpen,
}: {
  rows: OutwardDraft[];
  /** Số dòng của các trang trước, để cột # đánh số liền. */
  offset: number;
  onOpen: (id: string) => void;
}) {
  const t = useT();
  const copy = usePromotionCopy();
  return (
    <table className="hn-inbound-table">
      <thead>
        <tr>
          <th className="hn-inbound-col-index">#</th>
          <th className="hn-outbound-col-date">{copy("Ngày", "Date")}</th>
          <th className="hn-outbound-col-code">
            {copy("Số phiếu xuất", "Issue slip no.")}
          </th>
          <th className="hn-inbound-col-purchase-type">
            {copy("Loại phiếu xuất", "Issue type")}
          </th>
          <th className="hn-inbound-col-supplier">
            {copy("Người nhận", "Recipient")}
          </th>
          <th className="hn-inbound-col-supplier">
            {copy("Kho", "Warehouse")}
          </th>
          <th className="hn-outbound-col-quantity">
            {copy("Số lượng", "Quantity")}
          </th>
          <th className="hn-inbound-col-memo">
            {copy("Lý do MISA từ chối", "MISA rejection reason")}
          </th>
          <th className="hn-inbound-col-actions hn-col-pinned-right">
            {t("shared.table.actionsColumn")}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row, index) => (
          <tr key={row.id} {...rowActivationProps(() => onOpen(row.id))}>
            <td className="hn-inbound-index">{offset + index + 1}</td>
            <td data-label={copy("Ngày", "Date")}>
              {formatDate(row.doc_date)}
            </td>
            <td className="hn-inbound-code">
              <button type="button" onClick={() => onOpen(row.id)}>
                {row.issue_no}
              </button>
              <div className="hn-inbound-code-status">
                <span
                  className={`hn-inbound-status hn-inbound-status--${row.misa_error ? "cancelled" : "draft"}`}
                >
                  <i />
                  {row.misa_error
                    ? copy("MISA không nhận", "MISA rejected the request")
                    : copy("Nháp", "Draft")}
                </span>
              </div>
            </td>
            <td data-label={copy("Loại phiếu xuất", "Issue type")}>
              {row.type === "SALE"
                ? copy("1. Bán hàng", "1. Sales")
                : copy("Khác", "Other")}
            </td>
            <td data-label={copy("Người nhận", "Recipient")}>
              {row.recipient_name || EMPTY_TEXT}
            </td>
            <td
              data-label={copy("Kho", "Warehouse")}
            >{`${row.warehouse_code} - ${row.warehouse_name}`}</td>
            <td
              className="hn-inbound-amount-cell"
              data-label={copy("Số lượng", "Quantity")}
            >
              {formatQuantity(row.total_qty)}
            </td>
            <td
              className="hn-inbound-memo-cell"
              data-label={copy("Lý do MISA từ chối", "MISA rejection reason")}
            >
              <span title={row.misa_error ?? undefined}>
                {row.misa_error || EMPTY_TEXT}
              </span>
            </td>
            <td className="hn-inbound-actions-cell hn-col-pinned-right">
              <div className="hn-inbound-row-view">
                <button type="button" onClick={() => onOpen(row.id)}>
                  {copy("Sửa", "Edit")}
                </button>
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
