import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT } from "@/shared/i18n/useT";
import { formatQuantity } from "@/shared/utils/format-number";
import { usePromotionCopy } from "@/modules/master-data/components/promotion-copy";
import type { SalesLineNote } from "@/modules/sales/services/sales-invoice.service";
import "@/modules/inbound/components/inbound-lines-editor.css";
import "@/modules/inbound/components/inbound-receipt-form.css";

export interface OutboundIssueLine {
  key: string;
  sku: string;
  name: string;
  unit: string | null;
  warehouse: string;
  qty: number;
  /** Số kho đã xuất; chưa xuất thì không hiện cột này. */
  issued: number | null;
  promotion: boolean;
  debit: string | null;
  credit: string | null;
}

/** Bảng Hàng xuất chỉ xem, cùng kiểu với bảng Hàng tiền của phiếu nhập nhưng không có giá. */
export function OutboundIssueLines({
  lines,
  notes,
  posted,
  showAccounts,
}: {
  lines: OutboundIssueLine[];
  /** position = số dòng hàng đứng trước dòng ghi chú. */
  notes: SalesLineNote[];
  posted: boolean;
  /** Tài khoản kho và giá vốn: chỉ phiếu gửi MISA mới có. */
  showAccounts: boolean;
}) {
  const t = useT();
  const copy = usePromotionCopy();
  const columns = 5 + (showAccounts ? 2 : 0) + (posted ? 1 : 0);
  const total = (pick: (line: OutboundIssueLine) => number) =>
    formatQuantity(lines.reduce((sum, line) => sum + pick(line), 0));
  const noteRows = (match: (position: number) => boolean) =>
    notes.map((note, index) =>
      match(note.position) ? (
        <tr key={`note-${index}`} className="is-note">
          <td className="stk stk-0" />
          <td className="stk stk-1" />
          <td colSpan={columns} className="hn-inbound-lines__note">
            {note.text}
          </td>
        </tr>
      ) : null,
    );
  return (
    <section
      className="hn-inbound-lines is-view"
      aria-label={copy("Hàng xuất", "Goods issued")}
    >
      <div className="hn-inbound-lines__frame">
        <div className="hn-inbound-lines__scroll">
          <table className="hn-inbound-lines__table">
            <thead>
              <tr>
                <th className="stk stk-0">#</th>
                <th className="stk stk-1">{copy("Mã hàng", "SKU")}</th>
                <th>{t("inbound.detail.colName")}</th>
                <th>{copy("Hàng khuyến mại", "Promotional goods")}</th>
                <th>{t("inbound.misa.table.colWarehouse")}</th>
                {showAccounts ? (
                  <>
                    <th>{t("inbound.misa.table.colDebitAccount")}</th>
                    <th>{t("inbound.misa.table.colCreditAccount")}</th>
                  </>
                ) : null}
                <th>{t("inbound.receiptView.colUnit")}</th>
                <th className="num">{t("inbound.detail.infoQuantity")}</th>
                {posted ? (
                  <th className="num">{copy("Thực xuất", "Issued")}</th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => [
                noteRows((position) =>
                  index === 0 ? position <= 0 : position === index,
                ),
                <tr key={line.key}>
                  <td className="stk stk-0">{index + 1}</td>
                  <td className="stk stk-1">
                    <b>{line.sku || EMPTY_TEXT}</b>
                  </td>
                  <td>
                    <div className="hn-inbound-lines__name" title={line.name}>
                      {line.name || EMPTY_TEXT}
                    </div>
                  </td>
                  <td>{line.promotion ? copy("Có", "Yes") : "—"}</td>
                  <td>{line.warehouse || EMPTY_TEXT}</td>
                  {showAccounts ? (
                    <>
                      <td>{line.debit || EMPTY_TEXT}</td>
                      <td>{line.credit || EMPTY_TEXT}</td>
                    </>
                  ) : null}
                  <td>{line.unit || EMPTY_TEXT}</td>
                  <td className="num">{formatQuantity(line.qty)}</td>
                  {posted ? (
                    <td
                      className={`num${(line.issued ?? 0) < line.qty ? " is-short" : ""}`}
                    >
                      {formatQuantity(line.issued ?? 0)}
                    </td>
                  ) : null}
                </tr>,
              ])}
              {noteRows((position) => position >= Math.max(lines.length, 1))}
              {lines.length ? null : (
                <tr>
                  <td colSpan={columns + 2} className="hn-inbound-lines__empty">
                    {t("inbound.receiptView.noLines")}
                  </td>
                </tr>
              )}
            </tbody>
            <tfoot>
              <tr>
                <td className="stk stk-0" />
                <td className="stk stk-1" />
                <td colSpan={showAccounts ? 6 : 4} />
                <td className="num">{total((line) => line.qty)}</td>
                {posted ? (
                  <td className="num">{total((line) => line.issued ?? 0)}</td>
                ) : null}
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="hn-inbound-lines__pager">
          <span>
            {t("inbound.receiptView.lineTotal", { count: lines.length })}
          </span>
        </div>
      </div>
    </section>
  );
}
