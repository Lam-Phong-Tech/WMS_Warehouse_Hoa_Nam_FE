import { UiStatusBadge } from "@/shared/ui";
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
  onOpen,
}: {
  rows: OutwardDraft[];
  onOpen: (id: string) => void;
}) {
  const t = useT();
  const copy = usePromotionCopy();
  return (
    <table className="hn-inbound-table">
      <thead>
        <tr>
          <th className="hn-outbound-col-date">{copy("Ngày", "Date")}</th>
          <th className="hn-inbound-col-purchase-type">
            {copy("Số phiếu xuất", "Issue slip no.")}
          </th>
          <th className="hn-inbound-col-supplier">
            {copy("Trạng thái", "Status")}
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
          <th className="hn-inbound-col-actions hn-col-pinned-right">
            {t("shared.table.actionsColumn")}
          </th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id} {...rowActivationProps(() => onOpen(row.id))}>
            <td>{formatDate(row.doc_date)}</td>
            <td>
              <b>{row.issue_no}</b>
            </td>
            <td>
              <UiStatusBadge
                size="small"
                tone={row.misa_error ? "error" : "neutral"}
                label={
                  row.misa_error
                    ? copy("MISA không nhận", "MISA rejected the request")
                    : copy("Nháp", "Draft")
                }
              />
              {row.misa_error ? (
                <div className="hn-outbound-draft-error">{row.misa_error}</div>
              ) : null}
            </td>
            <td>
              {row.type === "SALE"
                ? copy("1. Bán hàng", "1. Sales")
                : copy("Khác", "Other")}
            </td>
            <td>{row.recipient_name || EMPTY_TEXT}</td>
            <td>{`${row.warehouse_code} - ${row.warehouse_name}`}</td>
            <td className="hn-inbound-amount-cell">
              {formatQuantity(row.total_qty)}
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
