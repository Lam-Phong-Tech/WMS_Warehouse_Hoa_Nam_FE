import { EMPTY_TEXT } from "@/shared/constants/display";
import { useT } from "@/shared/i18n/useT";
import { formatDate } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import type { InboundDetail } from "@/modules/inbound/types";

const MONEY_FORMATTER = new Intl.NumberFormat("vi-VN");

function moneyText(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return EMPTY_TEXT;
  }
  return `${MONEY_FORMATTER.format(Math.round(value))} đ`;
}

export interface InboundReceiptPrintDocumentProps {
  detail: InboundDetail;
  warehouseName?: string;
}

/**
 * Bản in phiếu nhập kho tối thiểu dựng từ dữ liệu chi tiết hiện có (chưa gọi
 * API in mới). Chỉ hiện cột đơn giá/thành tiền/TK khi người xem có quyền giá —
 * kiểm tra theo `detail.document.priceVisible` do BE trả, không dựa vào việc
 * payload dòng còn sót giá hay không.
 */
export function InboundReceiptPrintDocument({
  detail,
  warehouseName,
}: InboundReceiptPrintDocumentProps) {
  const t = useT();
  const priceVisible = Boolean(detail.document.priceVisible);
  const document = detail.document;
  const supplier = detail.supplier ?? document.supplier ?? null;
  const supplierText = supplier
    ? [supplier.code, supplier.name].filter(Boolean).join(" · ")
    : "";
  const warehouseLabel =
    warehouseName?.trim() || detail.misa?.header.warehouseName?.trim() || "";
  const receiptDate =
    document.postingDate || document.createdAt || document.date;
  const misaLineByLineId = new Map(
    (detail.misa?.lines ?? []).map((line) => [line.lineId, line]),
  );
  const allPriced =
    detail.lines.length > 0 &&
    detail.lines.every(
      (line) =>
        line.unitPrice !== null &&
        line.unitPrice !== undefined &&
        Number.isFinite(line.unitPrice),
    );
  const total = detail.lines.reduce(
    (sum, line) => sum + (line.unitPrice ?? 0) * line.scanned,
    0,
  );

  return (
    <article className="hn-inbound-print-doc">
      <header className="hn-inbound-print-head">
        <h1>{t("inbound.print.title")}</h1>
        <dl className="hn-inbound-print-meta">
          <div>
            <dt>{t("inbound.print.code")}</dt>
            <dd>{document.code || EMPTY_TEXT}</dd>
          </div>
          <div>
            <dt>{t("inbound.print.date")}</dt>
            <dd>{formatDate(receiptDate)}</dd>
          </div>
          <div>
            <dt>{t("inbound.print.warehouse")}</dt>
            <dd>{warehouseLabel || EMPTY_TEXT}</dd>
          </div>
          <div>
            <dt>{t("inbound.print.supplier")}</dt>
            <dd>{supplierText || EMPTY_TEXT}</dd>
          </div>
        </dl>
      </header>
      <table className="hn-inbound-print-table">
        <thead>
          <tr>
            <th scope="col">{t("inbound.print.colIndex")}</th>
            <th scope="col">{t("inbound.print.colSku")}</th>
            <th scope="col">{t("inbound.print.colName")}</th>
            <th scope="col">{t("inbound.print.colLot")}</th>
            <th scope="col">{t("inbound.print.colQty")}</th>
            <th scope="col">{t("inbound.print.colUnit")}</th>
            {priceVisible ? (
              <>
                <th scope="col">{t("inbound.print.colUnitPrice")}</th>
                <th scope="col">{t("inbound.print.colAmount")}</th>
                <th scope="col">{t("inbound.print.colDebitAccount")}</th>
                <th scope="col">{t("inbound.print.colCreditAccount")}</th>
              </>
            ) : null}
            <th scope="col">{t("inbound.print.colNote")}</th>
          </tr>
        </thead>
        <tbody>
          {detail.lines.map((line, index) => {
            const misaLine = misaLineByLineId.get(line.id);
            const amount =
              line.unitPrice !== null && line.unitPrice !== undefined
                ? line.unitPrice * line.scanned
                : null;
            return (
              <tr key={line.id}>
                <td>{index + 1}</td>
                <td>{line.sku || EMPTY_TEXT}</td>
                <td>{line.skuName || EMPTY_TEXT}</td>
                <td>{misaLine?.lotNo || EMPTY_TEXT}</td>
                <td className="is-num">{formatQuantity(line.scanned)}</td>
                <td>{line.productUnit || EMPTY_TEXT}</td>
                {priceVisible ? (
                  <>
                    <td className="is-num">{moneyText(line.unitPrice)}</td>
                    <td className="is-num">{moneyText(amount)}</td>
                    <td>{line.debitAccount || EMPTY_TEXT}</td>
                    <td>{line.creditAccount || EMPTY_TEXT}</td>
                  </>
                ) : null}
                <td>{line.note || EMPTY_TEXT}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {priceVisible ? (
        <div className="hn-inbound-print-total">
          <span>{t("inbound.print.total")}</span>:{" "}
          <strong>{allPriced ? moneyText(total) : EMPTY_TEXT}</strong>
        </div>
      ) : null}
    </article>
  );
}
