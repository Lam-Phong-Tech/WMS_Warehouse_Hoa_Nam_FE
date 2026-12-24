import { EMPTY_TEXT } from "@/shared/constants/display";
import { parseDateTime } from "@/shared/utils/format-date";
import { formatQuantity } from "@/shared/utils/format-number";
import type { OutboundDetail } from "@/modules/outbound/services/alignedOutboundService";

/** Bản in phiếu xuất kho (chứng từ tiếng Việt, không có giá). In trước khi xuất thì để trống số thực xuất. */
export function OutboundIssuePrintDocument({
  detail,
}: {
  detail: OutboundDetail;
}) {
  const doc = detail.document;
  const date = parseDateTime(doc.date);
  const posted = doc.status === "POSTED";
  const facts = [
    ["Người nhận hàng", doc.recipientName],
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
  return (
    <article className="hn-inbound-print-doc">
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
      <table className="hn-inbound-print-table">
        <thead>
          <tr>
            {[
              "STT",
              "Mã hàng",
              "Tên hàng",
              "ĐVT",
              "SL yêu cầu",
              "SL thực xuất",
              "Ghi chú",
            ].map((title) => (
              <th key={title} scope="col">
                {title}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {detail.lines.map((line, index) => (
            <tr key={line.id}>
              <td>{index + 1}</td>
              <td>{line.skuCode || EMPTY_TEXT}</td>
              <td>{line.skuName || EMPTY_TEXT}</td>
              <td className="hn-outbound-print-unit">{line.unit || ""}</td>
              <td className="is-num">{formatQuantity(line.expected)}</td>
              <td className="is-num">
                {posted ? formatQuantity(line.scanned) : ""}
              </td>
              <td>{line.note || ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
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
