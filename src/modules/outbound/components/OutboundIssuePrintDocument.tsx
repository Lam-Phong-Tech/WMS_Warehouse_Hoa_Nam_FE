import { EMPTY_TEXT } from "@/shared/constants/display";
import { parseDateTime } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import { COMPANY_NAME } from "@/modules/sales/components/sales-print-sheet";
import type {
  OutboundDetail,
  OutboundItemMatchRecord,
} from "@/modules/outbound/services/alignedOutboundService";
import { codeOf } from "./outbound-match";

/**
 * ACTUAL: có cột thực xuất; PLAIN: không có, theo file "Phiếu Xuất Kho - 2026.xlsx";
 * CODES: như ACTUAL, kèm serial và mã thùng của từng sản phẩm.
 */
export type OutboundPrintVariant = "ACTUAL" | "PLAIN" | "CODES";

/** Mã đã quét gom theo thùng, theo thứ tự quét; hàng lẻ không thùng nằm chung một nhóm. */
function cartonsOf(matches: OutboundItemMatchRecord[]) {
  const cartons = new Map<string, OutboundItemMatchRecord[]>();
  for (const match of matches) {
    const key = match.cartonCode ?? "";
    cartons.set(key, [...(cartons.get(key) ?? []), match]);
  }
  return [...cartons];
}

/** Bản in phiếu xuất kho (chứng từ tiếng Việt, không có giá). In trước khi xuất thì để trống số thực xuất. */
export function OutboundIssuePrintDocument({
  detail,
  variant = "ACTUAL",
}: {
  detail: OutboundDetail;
  variant?: OutboundPrintVariant;
}) {
  const doc = detail.document;
  const date = parseDateTime(doc.date);
  const posted = doc.status === "POSTED";
  const withActual = variant !== "PLAIN";
  const rows = detail.lines.map((line) => {
    const matches = detail.itemMatches.filter(
      (match) => match.lineId === line.id && match.status !== "REMOVED",
    );
    const cartons = cartonsOf(matches);
    return {
      line,
      cartons,
      // Số thùng lấy từ mã thùng của hàng đã quét; chưa quét thì để trống.
      boxes: cartons.filter(([code]) => code).length,
    };
  });
  const sum = (pick: (row: (typeof rows)[number]) => number) =>
    rows.reduce((total, row) => total + pick(row), 0);
  const boxes = sum((row) => row.boxes);
  const facts = [
    ["Tên khách hàng", doc.recipientName],
    ["Địa chỉ", doc.recipientAddress],
    ["Xuất tại kho", doc.warehouseLabel],
    [
      "Lý do xuất",
      [
        doc.note,
        doc.salesInvoice
          ? `theo chứng từ bán hàng ${doc.salesInvoice.invoiceNo}`
          : "",
      ]
        .filter(Boolean)
        .join(" "),
    ],
    ...(doc.shortageReason ? [["Lý do xuất thiếu", doc.shortageReason]] : []),
  ];
  const scanned = rows.filter((row) => row.cartons.length);
  return (
    <article className="hn-inbound-print-doc hn-outbound-print">
      <p className="hn-outbound-print-company">{COMPANY_NAME}</p>
      <header className="hn-inbound-print-head">
        <h1>Phiếu xuất kho</h1>
        <p className="hn-outbound-print-no">
          {date.isValid() ? date.format("[Ngày] DD [tháng] MM [năm] YYYY") : ""}
          <br />
          Số: <b>{doc.code}</b>
        </p>
        <dl className="hn-inbound-print-meta">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt>{label}</dt>
              <dd>{value && value !== "-" ? value : EMPTY_TEXT}</dd>
            </div>
          ))}
        </dl>
      </header>
      <table className="hn-inbound-print-table hn-outbound-print-lines">
        <thead>
          <tr>
            <th rowSpan={2}>STT</th>
            <th rowSpan={2}>Mã hàng</th>
            <th rowSpan={2}>Tên hàng</th>
            <th rowSpan={2}>Đơn vị tính</th>
            <th colSpan={2}>Số lượng</th>
            {withActual ? <th rowSpan={2}>Thực xuất</th> : null}
            <th rowSpan={2}>Ghi chú</th>
          </tr>
          <tr>
            <th>Thùng</th>
            <th>Chiếc</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ line, boxes: lineBoxes }, index) => (
            <tr key={line.id}>
              <td className="is-center">{index + 1}</td>
              <td className="is-code">{line.skuCode || EMPTY_TEXT}</td>
              <td>{line.skuName || EMPTY_TEXT}</td>
              <td className="is-center">{line.unit || ""}</td>
              <td className="is-center">
                {lineBoxes ? formatQuantity(lineBoxes) : ""}
              </td>
              <td className="is-center">{formatQuantity(line.expected)}</td>
              {withActual ? (
                <td className="is-center">
                  {posted ? formatQuantity(line.scanned) : ""}
                </td>
              ) : null}
              <td>{line.note || ""}</td>
            </tr>
          ))}
          <tr className="is-total">
            <td colSpan={4}>Cộng</td>
            <td>{boxes ? formatQuantity(boxes) : ""}</td>
            <td>{formatQuantity(sum((row) => row.line.expected))}</td>
            {withActual ? (
              <td>
                {posted ? formatQuantity(sum((row) => row.line.scanned)) : ""}
              </td>
            ) : null}
            <td />
          </tr>
        </tbody>
      </table>
      {variant === "CODES" ? (
        <section className="hn-outbound-print-codes">
          <h2>Serial và mã thùng của từng sản phẩm</h2>
          {scanned.length ? (
            <table className="hn-inbound-print-table">
              <thead>
                <tr>
                  <th>STT</th>
                  <th>Mã thùng</th>
                  <th>Serial</th>
                  <th>Số lượng</th>
                </tr>
              </thead>
              {scanned.map(({ line, cartons }) => (
                <tbody key={line.id}>
                  <tr className="is-product">
                    <td colSpan={3}>
                      {[line.skuCode, line.skuName].filter(Boolean).join(" - ")}
                    </td>
                    <td className="is-center">
                      {formatQuantity(
                        cartons
                          .flatMap(([, matches]) => matches)
                          .reduce((total, match) => total + match.quantity, 0),
                      )}
                    </td>
                  </tr>
                  {cartons.map(([carton, matches], index) => (
                    <tr key={carton}>
                      <td className="is-center">{index + 1}</td>
                      <td className="is-code">{carton || "Hàng lẻ"}</td>
                      <td>
                        <span className="hn-outbound-print-serials">
                          {matches.map((match) => (
                            <span key={match.id}>{codeOf(match)}</span>
                          ))}
                        </span>
                      </td>
                      <td className="is-center">
                        {formatQuantity(
                          matches.reduce(
                            (total, match) => total + match.quantity,
                            0,
                          ),
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              ))}
            </table>
          ) : (
            <p>Phiếu chưa quét mã nào.</p>
          )}
        </section>
      ) : null}
      <div className="hn-outbound-print-sign">
        {["Người lập phiếu", "Người nhận hàng", "Thủ kho", "Kế toán"].map(
          (title) => (
            <div key={title}>
              <b>{title}</b>
              <br />
              (Ký, họ tên)
            </div>
          ),
        )}
      </div>
    </article>
  );
}
