import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT } from "@/shared/i18n/useT";
import {
  lineViewAmount,
  misaPriceSourceLabel,
  type InboundLineView,
} from "./inbound-lines-view";
import "./inbound-lines-editor.css";

const money = new Intl.NumberFormat("vi-VN");

/** Bảng Hàng tiền chỉ xem: cùng cột và kiểu dáng với InboundLinesEditor của form tạo phiếu. */
export function InboundLinesView({
  lines,
  notes,
  warehouseCode,
}: {
  lines: InboundLineView[];
  /** position = số dòng hàng đứng trước dòng ghi chú. */
  notes: { position: number; text: string }[];
  warehouseCode: string;
}) {
  const t = useT();
  const amounts = lines.map(lineViewAmount);
  const totalAmount = amounts.reduce<number>((sum, v) => sum + (v ?? 0), 0);
  const totalQty = lines.reduce((sum, line) => sum + line.qty, 0);
  const missingPrice = amounts.filter((value) => value === null).length;
  const noteRows = (match: (position: number) => boolean) =>
    notes.map((note, index) =>
      match(note.position) ? (
        <tr key={`note-${index}`} className="is-note">
          <td className="stk stk-0" />
          <td className="stk stk-1" />
          <td colSpan={9} className="hn-inbound-lines__note">
            {note.text}
          </td>
        </tr>
      ) : null,
    );

  return (
    <section
      className="hn-inbound-lines is-view"
      aria-label={t("inbound.receiptView.goods")}
    >
      <div className="hn-inbound-lines__frame">
        <div className="hn-inbound-lines__scroll">
          <table className="hn-inbound-lines__table">
            <thead>
              <tr>
                <th className="stk stk-0">
                  {t("inbound.misa.table.colIndex")}
                </th>
                <th className="stk stk-1">{t("inbound.receiptView.colSku")}</th>
                <th>{t("inbound.detail.colName")}</th>
                <th>{t("inbound.misa.table.colWarehouse")}</th>
                <th>{t("inbound.misa.table.colDebitAccount")}</th>
                <th>{t("inbound.misa.table.colCreditAccount")}</th>
                <th>{t("inbound.receiptView.colUnit")}</th>
                <th className="num">{t("inbound.detail.infoQuantity")}</th>
                <th>{t("inbound.misa.table.colPriceSource")}</th>
                <th className="num">{t("inbound.misa.table.colUnitPrice")}</th>
                <th className="num">{t("inbound.misa.table.colAmount")}</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => {
                const amount = amounts[index];
                return [
                  noteRows((position) =>
                    index === 0 ? position <= 0 : position === index,
                  ),
                  <tr
                    key={line.key}
                    className={amount === null ? "is-error" : undefined}
                  >
                    <td className="stk stk-0">{index + 1}</td>
                    <td className="stk stk-1">
                      <b>{line.sku || EMPTY_TEXT}</b>
                    </td>
                    <td>
                      <div
                        className="hn-inbound-lines__name"
                        title={line.skuName}
                      >
                        {line.skuName || EMPTY_TEXT}
                      </div>
                    </td>
                    <td>{warehouseCode || EMPTY_TEXT}</td>
                    <td>{line.debitAccount || EMPTY_TEXT}</td>
                    <td>{line.creditAccount || EMPTY_TEXT}</td>
                    <td>{line.unit || EMPTY_TEXT}</td>
                    <td className="num">
                      {money.format(line.qty)}
                      {line.scanned > 0 ? (
                        <div className="hn-inbound-lines__hint">
                          {t("inbound.receiptView.scanned", {
                            count: line.scanned,
                          })}
                        </div>
                      ) : null}
                    </td>
                    <td>{misaPriceSourceLabel(line.priceSource, t)}</td>
                    <td className="num">
                      {line.unitPrice === null
                        ? EMPTY_TEXT
                        : money.format(line.unitPrice)}
                    </td>
                    <td className="num">
                      {amount === null ? EMPTY_TEXT : money.format(amount)}
                    </td>
                  </tr>,
                ];
              })}
              {noteRows((position) => position >= Math.max(lines.length, 1))}
              {lines.length === 0 ? (
                <tr>
                  <td colSpan={11} className="hn-inbound-lines__empty">
                    {t("inbound.receiptView.noLines")}
                  </td>
                </tr>
              ) : null}
            </tbody>
            <tfoot>
              <tr>
                <td className="stk stk-0" />
                <td className="stk stk-1" />
                <td colSpan={5} />
                <td className="num">{money.format(totalQty)}</td>
                <td colSpan={2} className="num">
                  {missingPrice ? (
                    <span className="hn-inbound-lines__warn">
                      {t("inbound.receiptView.missingPrice", {
                        count: missingPrice,
                      })}
                    </span>
                  ) : null}
                </td>
                <td className="num">{money.format(totalAmount)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="hn-inbound-lines__pager">
          <span>
            {t("inbound.receiptView.lineTotal", { count: lines.length })}
          </span>
          <b className="hn-inbound-lines__total">
            {t("inbound.receiptView.goodsTotal", {
              amount: money.format(totalAmount),
            })}
          </b>
        </div>
      </div>
    </section>
  );
}
