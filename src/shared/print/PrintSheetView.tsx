/** Một tờ phiếu trên giấy A4: dùng cho bản in và cho ô xem trước. */
import type { PrintSheet, SheetCell } from "./print-sheet";
import "./print.css";

export function PrintSheetView({ sheet }: { sheet: PrintSheet }) {
  return (
    <article className={`si-print si-print--${sheet.look}`}>
      <p className="si-print__company">{sheet.company}</p>
      <h1>{sheet.title}</h1>
      <p className="si-print__date">{sheet.date}</p>
      <p className="si-print__no">Số: {sheet.code}</p>
      {sheet.facts.map(({ label, value, bold }) => (
        <p className="si-print__field" key={label}>
          <span>{label}</span>
          {bold ? <b>{value}</b> : <span>{value}</span>}
        </p>
      ))}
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
              className={
                [
                  cell.align && (cell.align === "right" ? "n" : "c"),
                  cell.bold && "is-bold",
                  // Mã hàng, mã thùng luôn nằm trên một dòng.
                  cell.text && !cell.text.includes(" ") && "is-code",
                  cell.fill && "is-fill",
                ]
                  .filter(Boolean)
                  .join(" ") || undefined
              }
            >
              {cell.items ? (
                <span className="si-print__items">
                  {cell.items.map((item, position) => (
                    <span key={position}>{item}</span>
                  ))}
                </span>
              ) : (
                cell.text
              )}
            </td>
          ))}
        </tr>
      ))}
    </tbody>
  );
}
