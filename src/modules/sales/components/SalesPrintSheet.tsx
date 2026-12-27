/** Một toa hàng trên giấy A4: dùng cho bản in và cho ô xem trước. */
import type { PrintSheet, SheetCell } from "./sales-print-sheet";
import "./sales-invoice.css";

export function SalesPrintSheet({ sheet }: { sheet: PrintSheet }) {
  return (
    <article className={`si-print${sheet.detail ? " si-print--detail" : ""}`}>
      <p className="si-print__company">{sheet.company}</p>
      <h1>{sheet.title}</h1>
      <p className="si-print__date">{sheet.date}</p>
      <p className="si-print__no">{sheet.no}</p>
      <p className="si-print__field">
        <span>Tên khách hàng:</span>
        <b>{sheet.customer}</b>
      </p>
      {sheet.address ? (
        <p className="si-print__field">
          <span>Địa chỉ:</span>
          <span>{sheet.address}</span>
        </p>
      ) : null}
      <table>
        <thead>
          {sheet.head.map((row, index) => (
            <tr key={index}>
              {row.map((cell) => (
                <th
                  key={cell.text}
                  colSpan={cell.colSpan}
                  rowSpan={cell.rowSpan}
                >
                  {cell.text}
                </th>
              ))}
            </tr>
          ))}
        </thead>
        <Rows rows={sheet.body} />
        {sheet.sums.length ? (
          <Rows rows={sheet.sums} className="si-print__sums" />
        ) : null}
      </table>
      {sheet.totals.length ? (
        <dl>
          {sheet.totals.map(({ label, cell, bold }) => (
            <div key={label} className={bold ? "is-total" : undefined}>
              <dt>{label}</dt>
              <dd>{cell.text}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {sheet.words ? <p>{sheet.words}</p> : null}
      <div className="si-print__sign">
        {sheet.signatures.map((title) => (
          <div key={title}>
            <b>{title}</b>
            <br />
            (Ký, họ tên)
          </div>
        ))}
      </div>
    </article>
  );
}

function Rows({
  rows,
  className,
}: {
  rows: SheetCell[][];
  className?: string;
}) {
  return (
    <tbody className={className}>
      {rows.map((row, index) => (
        <tr key={index}>
          {row.map((cell, column) => (
            <td
              key={column}
              colSpan={cell.colSpan}
              rowSpan={cell.rowSpan}
              className={cell.align && (cell.align === "right" ? "n" : "c")}
            >
              {cell.text}
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}
